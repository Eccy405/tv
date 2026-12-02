import React, { useCallback, useEffect, useRef, useState } from 'react';
import Hls, { ErrorData } from 'hls.js';
import {
  BadgeCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  EyeOff,
  Heart,
  Lock,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Radar,
  RefreshCw,
  Settings2,
  SkipForward,
  Square,
  Tv,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { CATEGORY_LABELS_ES } from '../services/iptvService';
import { QualityLevel, SleepTimerMinutes, TVChannel } from '../types/tv';

interface VideoPlayerProps {
  channel: TVChannel | null;
  autoPlay: boolean;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onPrevChannel: () => void;
  onNextChannel: () => void;
  onHideChannel: (channelId: string) => void;
  hasChannels: boolean;
  sleepMinutes: SleepTimerMinutes;
  sleepRemainingSec: number | null;
  onSetSleepMinutes: (minutes: SleepTimerMinutes) => void;
  onPlaybackActivated: () => void;
  isAutoSkipping: boolean;
  autoSkipAttempts: number;
  onStartAutoSkip: () => void;
  onCancelAutoSkip: () => void;
  onStreamSuccess: () => void;
  onStreamFatalError: (channelId: string) => void;
}

const SLEEP_OPTIONS: Array<{ value: SleepTimerMinutes; label: string }> = [
  { value: 0, label: 'Apagado' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '60 min' },
];

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function classifyHlsError(data: ErrorData): string {
  if (
    data.type === Hls.ErrorTypes.MEDIA_ERROR ||
    data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR ||
    data.details === Hls.ErrorDetails.MANIFEST_INCOMPATIBLE_CODECS_ERROR
  ) {
    return 'Formato no soportado';
  }

  const code = data.response?.code;
  if (code === 404 || code === 410 || code === 500 || code === 502 || code === 503 || code === 504) {
    return `Stream offline (${code})`;
  }
  if (code === 401 || code === 403 || code === 451) {
    return `CORS / Bloqueo de origen (${code})`;
  }
  if (
    data.details === Hls.ErrorDetails.MANIFEST_LOAD_TIMEOUT ||
    data.details === Hls.ErrorDetails.LEVEL_LOAD_TIMEOUT ||
    data.details === Hls.ErrorDetails.FRAG_LOAD_TIMEOUT
  ) {
    return 'Stream offline (404/503 o tiempo agotado)';
  }
  if (!code || code === 0) {
    return 'CORS / Bloqueo de origen';
  }
  return `Stream offline (${code})`;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  channel,
  autoPlay,
  isFavorite,
  onToggleFavorite,
  onPrevChannel,
  onNextChannel,
  onHideChannel,
  hasChannels,
  sleepMinutes,
  sleepRemainingSec,
  onSetSleepMinutes,
  onPlaybackActivated,
  isAutoSkipping,
  autoSkipAttempts,
  onStartAutoSkip,
  onCancelAutoSkip,
  onStreamSuccess,
  onStreamFatalError,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const onStreamSuccessRef = useRef(onStreamSuccess);
  const onStreamFatalErrorRef = useRef(onStreamFatalError);
  const isAutoSkippingRef = useRef(isAutoSkipping);

  useEffect(() => {
    onStreamSuccessRef.current = onStreamSuccess;
    onStreamFatalErrorRef.current = onStreamFatalError;
    isAutoSkippingRef.current = isAutoSkipping;
  }, [onStreamSuccess, onStreamFatalError, isAutoSkipping]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPiPActive, setIsPiPActive] = useState(false);
  const [showStatic, setShowStatic] = useState(false);
  const [signalError, setSignalError] = useState<string | null>(null);
  const [signalErrorDetail, setSignalErrorDetail] = useState<string | null>(null);
  const [isCorsError, setIsCorsError] = useState(false);
  const [copiedVlc, setCopiedVlc] = useState(false);
  const [streamIndex, setStreamIndex] = useState(0);
  const [retrySeed, setRetrySeed] = useState(0);

  // Calidades HLS
  const [qualityLevels, setQualityLevels] = useState<QualityLevel[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1); // -1 = Auto
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [showSleepMenu, setShowSleepMenu] = useState(false);

  const supportsPiP =
    typeof document !== 'undefined' &&
    'pictureInPictureEnabled' in document &&
    document.pictureInPictureEnabled;

  // Efecto de estática CRT en canvas (180ms) al cambiar de canal
  const triggerCrtStatic = useCallback(() => {
    setShowStatic(true);
    let animId = 0;
    const startedAt = performance.now();

    const drawNoise = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const imgData = ctx.createImageData(w, h);
          const data = imgData.data;
          for (let i = 0; i < data.length; i += 4) {
            const v = Math.random() * 190;
            // Tinte púrpura sutil estilo Black Dragon
            data[i] = Math.min(255, v * 0.95 + 18);
            data[i + 1] = v * 0.82;
            data[i + 2] = Math.min(255, v * 1.05 + 32);
            data[i + 3] = 235;
          }
          ctx.putImageData(imgData, 0, 0);
        }
      }

      if (now - startedAt < 185) {
        animId = requestAnimationFrame(drawNoise);
      } else {
        setShowStatic(false);
      }
    };

    animId = requestAnimationFrame(drawNoise);
    return () => cancelAnimationFrame(animId);
  }, []);

  // Reiniciar índice de stream al cambiar de canal
  useEffect(() => {
    setStreamIndex(0);
    setSignalError(null);
    setSignalErrorDetail(null);
    setIsCorsError(false);
    setCopiedVlc(false);
    setQualityLevels([]);
    setSelectedQuality(-1);
    setShowQualityMenu(false);
    if (channel) {
      return triggerCrtStatic();
    }
    return undefined;
  }, [channel?.id, triggerCrtStatic]);

  // Motor HLS.js / Video nativo
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel) return;

    const activeStream = channel.streams[streamIndex];
    if (!activeStream) {
      setSignalError('Señal no disponible');
      setSignalErrorDetail('Stream offline (404/503)');
      setIsCorsError(false);
      setIsBuffering(false);
      onStreamFatalErrorRef.current(channel.id);
      return;
    }

    // Limpiar instancia anterior
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    setSignalError(null);
    setSignalErrorDetail(null);
    setIsCorsError(false);
    setCopiedVlc(false);
    setIsBuffering(autoPlay);
    setQualityLevels([]);
    setSelectedQuality(-1);

    let mediaRecoveryAttempts = 0;
    let networkRecoveryAttempts = 0;

    const tryFallbackOrFail = (reason: string) => {
      if (streamIndex + 1 < channel.streams.length) {
        setStreamIndex((prev) => prev + 1);
      } else {
        setIsBuffering(false);
        setIsPlaying(false);
        setSignalError('Señal no disponible');
        setSignalErrorDetail(reason);
        setIsCorsError(reason.toLowerCase().includes('cors'));
        onStreamFatalErrorRef.current(channel.id);
      }
    };

    const startPlaybackIfAllowed = () => {
      onStreamSuccessRef.current();
      if (!autoPlay) {
        video.pause();
        setIsPlaying(false);
        setIsBuffering(false);
        return;
      }
      video
        .play()
        .then(() => {
          setIsPlaying(true);
          setIsBuffering(false);
        })
        .catch(() => {
          // Si el navegador bloquea autoplay con audio, dejamos en pausa lista para reproducir
          setIsPlaying(false);
          setIsBuffering(false);
        });
    };

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 30,
        maxBufferLength: 20,
        manifestLoadingTimeOut: isAutoSkippingRef.current ? 6000 : 10000,
        levelLoadingTimeOut: isAutoSkippingRef.current ? 6000 : 10000,
        fragLoadingTimeOut: 12000,
        manifestLoadingMaxRetry: isAutoSkippingRef.current ? 1 : 2,
        manifestLoadingRetryDelay: 900,
        levelLoadingMaxRetry: isAutoSkippingRef.current ? 1 : 2,
        fragLoadingMaxRetry: 2,
        fragLoadingRetryDelay: 900,
      });

      hlsRef.current = hls;
      hls.loadSource(activeStream.url);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        const parsedLevels: QualityLevel[] = data.levels
          .map((lvl, idx) => ({
            index: idx,
            height: lvl.height || 0,
            width: lvl.width || 0,
            bitrate: lvl.bitrate || 0,
            label: lvl.height
              ? `${lvl.height}p`
              : `${Math.round((lvl.bitrate || 0) / 1000)} kbps`,
          }))
          .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);

        setQualityLevels(parsedLevels);
        startPlaybackIfAllowed();
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;

        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveryAttempts < 1) {
          mediaRecoveryAttempts += 1;
          hls.recoverMediaError();
          return;
        }

        const statusCode = data.response?.code;
        const isHardHttpBlock =
          statusCode === 401 || statusCode === 403 || statusCode === 404 || statusCode === 410;

        // Reintento suave en errores de red transitorios antes de marcar el canal como caído
        if (
          data.type === Hls.ErrorTypes.NETWORK_ERROR &&
          !isHardHttpBlock &&
          !isAutoSkippingRef.current &&
          networkRecoveryAttempts < 1
        ) {
          networkRecoveryAttempts += 1;
          hls.startLoad();
          return;
        }

        const reason = classifyHlsError(data);
        hls.destroy();
        hlsRef.current = null;
        tryFallbackOrFail(reason);
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = activeStream.url;
      const onLoaded = () => startPlaybackIfAllowed();
      const onErr = () => tryFallbackOrFail('Stream offline (404/503) o formato no soportado');
      video.addEventListener('loadedmetadata', onLoaded, { once: true });
      video.addEventListener('error', onErr, { once: true });
      return () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onErr);
      };
    } else {
      setSignalError('Señal no disponible');
      setSignalErrorDetail('Formato no soportado');
      setIsBuffering(false);
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [channel, streamIndex, retrySeed, autoPlay]);

  // Sincronizar volumen y silencio
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = isMuted;
  }, [volume, isMuted]);

  // Pausar automáticamente cuando expire el temporizador de apagado (sleepRemainingSec === 0)
  useEffect(() => {
    if (sleepRemainingSec === 0) {
      const video = videoRef.current;
      if (video && !video.paused) {
        video.pause();
        setIsPlaying(false);
      }
      if (document.pictureInPictureElement) {
        document.exitPictureInPicture().catch(() => undefined);
      }
    }
  }, [sleepRemainingSec]);

  // Eventos nativos de fullscreen y PiP
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const video = videoRef.current;
    const onEnterPiP = () => setIsPiPActive(true);
    const onLeavePiP = () => setIsPiPActive(false);

    document.addEventListener('fullscreenchange', onFsChange);
    video?.addEventListener('enterpictureinpicture', onEnterPiP);
    video?.addEventListener('leavepictureinpicture', onLeavePiP);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      video?.removeEventListener('enterpictureinpicture', onEnterPiP);
      video?.removeEventListener('leavepictureinpicture', onLeavePiP);
    };
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || !channel || signalError) return;
    if (video.paused) {
      onPlaybackActivated();
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, [channel, signalError, onPlaybackActivated]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => undefined);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !supportsPiP) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignorar si el video aún no tiene metadata suficiente
    }
  }, [supportsPiP]);

  const handleSelectQuality = (levelIndex: number) => {
    setSelectedQuality(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
    setShowQualityMenu(false);
  };

  // Atajos de teclado del reproductor: M (mute), F (fullscreen), Space (play/pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleMute, toggleFullscreen, togglePlay]);

  const handleCopyStreamUrl = useCallback(async () => {
    if (!channel) return;
    const url = channel.streams[streamIndex]?.url ?? channel.streams[0]?.url;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedVlc(true);
    window.setTimeout(() => setCopiedVlc(false), 2500);
  }, [channel, streamIndex]);

  const currentQualityLabel =
    selectedQuality === -1
      ? 'Auto'
      : qualityLevels.find((q) => q.index === selectedQuality)?.label ?? 'Auto';

  const primaryCategory = channel?.categories[0];
  const categoryLabel = primaryCategory
    ? CATEGORY_LABELS_ES[primaryCategory] ?? primaryCategory
    : 'TV Abierta';

  return (
    <section className="flex flex-col gap-3">
      {/* Pantalla 16:9 */}
      <div
        ref={containerRef}
        className="relative aspect-video w-full overflow-hidden rounded-2xl border border-obsidian-700 bg-black shadow-2xl shadow-purple-950/30"
      >
        <video
          ref={videoRef}
          playsInline
          onPlaying={() => {
            setIsPlaying(true);
            setIsBuffering(false);
          }}
          onPause={() => setIsPlaying(false)}
          onWaiting={() => setIsBuffering(true)}
          onClick={togglePlay}
          className="h-full w-full object-contain bg-black cursor-pointer"
        />

        {/* Canvas de Estática CRT retro al cambiar de canal */}
        <canvas
          ref={canvasRef}
          width={240}
          height={135}
          className={`pointer-events-none absolute inset-0 h-full w-full crt-scanlines transition-opacity duration-75 ${
            showStatic ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Estado vacío (ningún canal seleccionado) */}
        {!channel && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-obsidian-950/95 p-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-purple-500/40 bg-purple-600/10 text-purple-400 shadow-dragon-glow">
              <Tv className="w-7 h-7" />
            </div>
            <h2 className="text-base font-semibold text-zinc-100">
              Selecciona un canal en la guía
            </h2>
            <p className="mt-1 max-w-sm text-xs text-zinc-400">
              Streaming directo HTTPS sin anuncios ni rastreadores. Usa ↑ / ↓ para hacer zapping.
            </p>
          </div>
        )}

        {/* Overlay de canal restaurado en pausa al abrir la app */}
        {channel && !isPlaying && !isBuffering && !signalError && !showStatic && (
          <button
            type="button"
            onClick={togglePlay}
            className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[2px] transition-colors hover:bg-black/45"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full border border-purple-400/70 bg-purple-600/90 text-white shadow-xl shadow-purple-600/40 transition-transform hover:scale-105">
              <Play className="w-7 h-7 ml-0.5 fill-white" />
            </span>
            <span className="mt-3 rounded-full border border-obsidian-700 bg-obsidian-950/90 px-3 py-1 text-xs font-medium text-zinc-200">
              {channel.name} · Toca para sintonizar
            </span>
          </button>
        )}

        {/* Indicador de buffering o Auto-Skip buscando canal activo */}
        {channel && (isBuffering || isAutoSkipping) && !signalError && !showStatic && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 p-4 text-center">
            <RefreshCw className="w-8 h-8 text-purple-400 animate-spin" />
            <span className="mt-2 rounded-full bg-obsidian-950/90 px-3.5 py-1 text-xs font-medium text-purple-200 border border-purple-500/35">
              {isAutoSkipping
                ? `Buscando canal activo... (${autoSkipAttempts}) · ${channel.name}`
                : 'Sintonizando señal...'}
            </span>
            {isAutoSkipping && (
              <button
                type="button"
                onClick={onCancelAutoSkip}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-obsidian-700 bg-obsidian-900/95 hover:border-red-500/50 hover:text-red-300 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors"
              >
                <Square className="w-3 h-3 fill-current" />
                Detener búsqueda
              </button>
            )}
          </div>
        )}

        {/* Pantalla limpia de Error de Señal (CORS / Geobloqueo / Offline) */}
        {channel && signalError && !showStatic && !isAutoSkipping && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-obsidian-950/95 crt-scanlines p-5 sm:p-6 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-purple-500/40 bg-purple-600/15 text-purple-300">
              <WifiOff className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-zinc-100 max-w-md">{signalError}</p>
            {signalErrorDetail && (
              <span className="mt-1.5 inline-flex items-center rounded-full border border-purple-500/35 bg-purple-600/15 px-2.5 py-0.5 font-mono text-[11px] text-purple-200">
                Motivo: {signalErrorDetail}
              </span>
            )}
            <p className="mt-1.5 text-xs text-zinc-400">
              Canal: <span className="text-zinc-200 font-medium">{channel.name}</span>
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {hasChannels && (
                <button
                  type="button"
                  onClick={onStartAutoSkip}
                  className="inline-flex items-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-500 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-purple-600/30 transition-colors"
                >
                  <Radar className="w-4 h-4" />
                  Siguiente canal activo (Auto-Skip)
                </button>
              )}

              {isCorsError && channel.streams.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyStreamUrl}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                    copiedVlc
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                      : 'border-purple-500/50 bg-purple-600/15 hover:bg-purple-600/25 text-purple-200'
                  }`}
                >
                  {copiedVlc ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedVlc ? '¡Copiado!' : 'Copiar enlace .m3u8 (VLC)'}
                </button>
              )}

              {hasChannels && (
                <button
                  type="button"
                  onClick={onNextChannel}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-obsidian-700 bg-obsidian-850 hover:border-purple-500/50 px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition-colors"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Siguiente
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setStreamIndex(0);
                  setRetrySeed((s) => s + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-obsidian-700 bg-obsidian-850 hover:border-purple-500/50 px-3.5 py-2.5 text-xs font-medium text-zinc-200 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reintentar
              </button>

              <button
                type="button"
                onClick={() => onHideChannel(channel.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-obsidian-700 bg-obsidian-900 hover:border-red-500/40 hover:text-red-300 px-3.5 py-2.5 text-xs font-medium text-zinc-400 transition-colors"
              >
                <EyeOff className="w-3.5 h-3.5" />
                Ocultar en esta sesión
              </button>
            </div>
          </div>
        )}

        {/* Badges superiores discretos en pantalla */}
        {channel && (
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
            {isPlaying && !signalError && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-obsidian-950/80 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-purple-200 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-purple-400 animate-pulse" />
                EN VIVO
              </span>
            )}
            {sleepRemainingSec !== null && sleepRemainingSec > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-obsidian-700 bg-obsidian-950/80 px-2.5 py-1 font-mono text-[10px] text-purple-300 backdrop-blur-sm">
                <Clock className="w-3 h-3" />
                {formatCountdown(sleepRemainingSec)}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Consola / Barra de Controles estilo Televisor */}
      <div className="rounded-2xl border border-obsidian-700 bg-obsidian-850/95 p-3 sm:p-4">
        {/* Fila superior: Info del canal + Zapping CH- / CH+ */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-obsidian-700/80">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm sm:text-base font-bold text-zinc-100">
                {channel ? channel.name : 'Sin canal sintonizado'}
              </h2>
              {channel && (
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  title={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                  className={`rounded-lg p-1.5 transition-colors ${
                    isFavorite
                      ? 'text-purple-400 bg-purple-500/15'
                      : 'text-zinc-500 hover:text-zinc-200 hover:bg-obsidian-700/60'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isFavorite ? 'fill-purple-400' : ''}`} />
                </button>
              )}
            </div>
            {channel && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                <span className="rounded bg-obsidian-950 px-1.5 py-0.5 font-mono text-zinc-300 border border-obsidian-700">
                  {channel.isCustom ? 'M3U LOCAL' : channel.country}
                </span>
                <span>{categoryLabel}</span>
                <span className="inline-flex items-center gap-1 text-emerald-400/90">
                  <Lock className="w-3 h-3" />
                  HTTPS
                </span>
                {channel.isVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-purple-500/40 bg-purple-600/15 px-2 py-0.5 text-[10px] font-semibold text-purple-200">
                    <BadgeCheck className="w-3 h-3 text-purple-400" />
                    Verificado
                  </span>
                )}
                {channel.streams.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setStreamIndex((prev) => (prev + 1) % channel.streams.length)
                    }
                    title="Alternar entre señales HTTPS disponibles de este canal"
                    className="rounded-md border border-purple-500/40 bg-purple-600/15 hover:bg-purple-600/30 px-1.5 py-0.5 font-mono text-[10px] text-purple-200 transition-colors"
                  >
                    Señal {streamIndex + 1}/{channel.streams.length}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Controles Zapping CH- / CH+ */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrevChannel}
              disabled={!hasChannels}
              title="Canal anterior (↑)"
              className="inline-flex items-center gap-1 rounded-xl border border-obsidian-700 bg-obsidian-900 hover:border-purple-500/60 hover:text-purple-200 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              CH -
            </button>
            <button
              type="button"
              onClick={onNextChannel}
              disabled={!hasChannels}
              title="Canal siguiente (↓)"
              className="inline-flex items-center gap-1 rounded-xl border border-obsidian-700 bg-obsidian-900 hover:border-purple-500/60 hover:text-purple-200 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors"
            >
              CH +
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Fila inferior: Reproducción, Volumen, Calidad, Sleep Timer, PiP y Fullscreen */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          {/* Play/Pause + Volumen */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              disabled={!channel || Boolean(signalError)}
              title="Reproducir / Pausar (Espacio)"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white transition-colors shadow-md shadow-purple-600/25"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              title="Silenciar (M)"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-obsidian-700 bg-obsidian-900 hover:border-purple-500/50 text-zinc-300 hover:text-white transition-colors"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4 text-purple-400" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setVolume(v);
                if (v > 0 && isMuted) setIsMuted(false);
              }}
              aria-label="Volumen"
              className="w-20 sm:w-24 accent-purple-500 cursor-pointer"
            />
          </div>

          {/* Utilidades: Calidad HLS, Temporizador, PiP, Pantalla completa */}
          <div className="flex items-center gap-1.5">
            {/* Selector de Calidad HLS */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowQualityMenu((v) => !v);
                  setShowSleepMenu(false);
                }}
                disabled={qualityLevels.length === 0}
                title="Calidad de video HLS"
                className="inline-flex items-center gap-1.5 rounded-xl border border-obsidian-700 bg-obsidian-900 hover:border-purple-500/50 disabled:opacity-40 px-2.5 py-2 text-xs font-medium text-zinc-300 transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5 text-purple-400" />
                <span>{currentQualityLabel}</span>
              </button>

              {showQualityMenu && qualityLevels.length > 0 && (
                <div className="absolute bottom-full right-0 mb-2 z-30 w-36 rounded-xl border border-obsidian-700 bg-obsidian-900 p-1.5 shadow-xl shadow-black/60">
                  <button
                    type="button"
                    onClick={() => handleSelectQuality(-1)}
                    className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                      selectedQuality === -1
                        ? 'bg-purple-600/25 text-purple-200 font-semibold'
                        : 'text-zinc-300 hover:bg-obsidian-800'
                    }`}
                  >
                    Automático
                  </button>
                  {qualityLevels.map((lvl) => (
                    <button
                      key={lvl.index}
                      type="button"
                      onClick={() => handleSelectQuality(lvl.index)}
                      className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        selectedQuality === lvl.index
                          ? 'bg-purple-600/25 text-purple-200 font-semibold'
                          : 'text-zinc-300 hover:bg-obsidian-800'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Temporizador de apagado (Sleep Timer) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowSleepMenu((v) => !v);
                  setShowQualityMenu(false);
                }}
                title="Temporizador de apagado"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors ${
                  sleepMinutes > 0
                    ? 'border-purple-500/60 bg-purple-600/20 text-purple-200'
                    : 'border-obsidian-700 bg-obsidian-900 hover:border-purple-500/50 text-zinc-300'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-purple-400" />
                <span className="hidden sm:inline">
                  {sleepRemainingSec !== null && sleepRemainingSec > 0
                    ? formatCountdown(sleepRemainingSec)
                    : 'Sleep'}
                </span>
              </button>

              {showSleepMenu && (
                <div className="absolute bottom-full right-0 mb-2 z-30 w-36 rounded-xl border border-obsidian-700 bg-obsidian-900 p-1.5 shadow-xl shadow-black/60">
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Apagar en
                  </p>
                  {SLEEP_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onSetSleepMinutes(opt.value);
                        setShowSleepMenu(false);
                      }}
                      className={`w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        sleepMinutes === opt.value
                          ? 'bg-purple-600/25 text-purple-200 font-semibold'
                          : 'text-zinc-300 hover:bg-obsidian-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Picture-in-Picture */}
            {supportsPiP && (
              <button
                type="button"
                onClick={togglePiP}
                disabled={!channel || Boolean(signalError)}
                title="Modo Picture-in-Picture (Ventana flotante)"
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors disabled:opacity-40 ${
                  isPiPActive
                    ? 'border-purple-500 bg-purple-600/25 text-purple-200'
                    : 'border-obsidian-700 bg-obsidian-900 hover:border-purple-500/50 text-zinc-300 hover:text-white'
                }`}
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
            )}

            {/* Pantalla Completa */}
            <button
              type="button"
              onClick={toggleFullscreen}
              title="Pantalla completa (F)"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-obsidian-700 bg-obsidian-900 hover:border-purple-500/50 text-zinc-300 hover:text-white transition-colors"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Leyenda discreta de atajos de teclado en escritorio */}
        <div className="mt-2.5 hidden sm:flex items-center justify-between text-[10px] text-zinc-500 pt-2 border-t border-obsidian-700/50">
          <span>
            Atajos: <kbd className="rounded bg-obsidian-950 px-1 py-0.5 text-zinc-400">↑</kbd>{' '}
            <kbd className="rounded bg-obsidian-950 px-1 py-0.5 text-zinc-400">↓</kbd> Zapping ·{' '}
            <kbd className="rounded bg-obsidian-950 px-1 py-0.5 text-zinc-400">Espacio</kbd> Pausa ·{' '}
            <kbd className="rounded bg-obsidian-950 px-1 py-0.5 text-zinc-400">M</kbd> Mutear ·{' '}
            <kbd className="rounded bg-obsidian-950 px-1 py-0.5 text-zinc-400">F</kbd> Pantalla completa
          </span>
          <span className="text-zinc-500">100% libre de anuncios y rastreadores</span>
        </div>
      </div>
    </section>
  );
};
