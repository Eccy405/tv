import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Globe,
  Link2,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  FEATURED_CATEGORIES,
  fetchAndParseM3UUrl,
  isValidHttpsUrl,
  parseM3UContent,
} from '../services/iptvService';
import { TVChannel } from '../types/tv';

interface CustomStreamModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportChannels: (channels: TVChannel[], playFirst?: boolean) => void;
}

type ModalMode = 'url' | 'm3u-url' | 'file';

export const CustomStreamModal: React.FC<CustomStreamModalProps> = ({
  isOpen,
  onClose,
  onImportChannels,
}) => {
  const [mode, setMode] = useState<ModalMode>('url');
  const [channelName, setChannelName] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [m3uListUrl, setM3uListUrl] = useState('');
  const [isFetchingList, setIsFetchingList] = useState(false);
  const [category, setCategory] = useState('custom');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const resetMessages = () => {
    setError(null);
    setInfo(null);
  };

  const handleAddSingleUrl = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const cleanUrl = streamUrl.trim();
    const cleanName = channelName.trim();

    if (!cleanName) {
      setError('Ingresa un nombre para identificar el canal.');
      return;
    }

    if (!isValidHttpsUrl(cleanUrl)) {
      setError(
        'Por seguridad, solo se permiten URLs HTTPS válidas (https://...). Los enlaces HTTP se bloquean.',
      );
      return;
    }

    const newChannel: TVChannel = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      country: 'CUSTOM',
      categories: [category],
      streams: [{ url: cleanUrl }],
      isCustom: true,
    };

    onImportChannels([newChannel], true);
    setChannelName('');
    setStreamUrl('');
    setCategory('custom');
    onClose();
  };

  const handleFetchM3UUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const cleanUrl = m3uListUrl.trim();
    if (!isValidHttpsUrl(cleanUrl)) {
      setError(
        'Por seguridad, la URL de la lista .m3u debe usar HTTPS (https://...). Los enlaces HTTP se rechazan.',
      );
      return;
    }

    setIsFetchingList(true);
    try {
      const { channels, skippedNonHttps, skippedNsfw = 0 } = await fetchAndParseM3UUrl(cleanUrl);
      if (channels.length === 0) {
        setError(
          skippedNonHttps > 0 || skippedNsfw > 0
            ? `No se encontraron canales válidos. Se descartaron ${skippedNonHttps} enlaces HTTP inseguros y ${skippedNsfw} entradas NSFW.`
            : 'No se encontraron streams HTTPS válidos (.m3u8) en la lista.',
        );
        return;
      }

      onImportChannels(channels, false);
      const extras: string[] = [];
      if (skippedNonHttps > 0) extras.push(`${skippedNonHttps} HTTP descartados`);
      if (skippedNsfw > 0) extras.push(`${skippedNsfw} NSFW filtrados`);
      setInfo(
        `Se importaron ${channels.length} canales HTTPS en tu navegador.${
          extras.length > 0 ? ` (${extras.join(', ')}).` : ''
        }`,
      );
      setM3uListUrl('');
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (Verifica que el servidor permita CORS o descarga el .m3u y súbelo localmente).`
          : 'No se pudo descargar o procesar la lista M3U.',
      );
    } finally {
      setIsFetchingList(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    resetMessages();
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (!text.trim()) {
        setError('El archivo está vacío o no pudo leerse como texto M3U.');
        return;
      }

      const { channels, skippedNonHttps, skippedNsfw = 0 } = parseM3UContent(text);
      if (channels.length === 0) {
        setError(
          skippedNonHttps > 0 || skippedNsfw > 0
            ? `No se encontraron canales válidos. Se descartaron ${skippedNonHttps} streams HTTP inseguros y ${skippedNsfw} entradas NSFW.`
            : 'No se encontraron streams HTTPS válidos (.m3u8) en el archivo.',
        );
        return;
      }

      onImportChannels(channels, false);
      const extras: string[] = [];
      if (skippedNonHttps > 0) extras.push(`${skippedNonHttps} HTTP descartados`);
      if (skippedNsfw > 0) extras.push(`${skippedNsfw} NSFW filtrados`);
      setInfo(
        `Se importaron ${channels.length} canales HTTPS localmente.${
          extras.length > 0 ? ` (${extras.join(', ')}).` : ''
        }`,
      );
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };

    reader.onerror = () => {
      setError('Error al leer el archivo local.');
    };

    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-stream-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-obsidian-700 bg-obsidian-850 shadow-2xl shadow-purple-950/40 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-obsidian-700 px-5 py-4">
          <div>
            <h2 id="custom-stream-modal-title" className="text-base font-semibold text-zinc-100">
              Añadir Canales o Lista M3U
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
              Procesamiento 100% cliente · Solo HTTPS · Filtro NSFW
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-obsidian-700 hover:text-zinc-100 transition-colors"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-2 px-5 pt-4">
          <button
            type="button"
            onClick={() => {
              setMode('url');
              resetMessages();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-medium border transition-all ${
              mode === 'url'
                ? 'border-purple-500/70 bg-purple-600/20 text-purple-200 shadow-dragon-glow'
                : 'border-obsidian-700 bg-obsidian-900 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span>URL .m3u8</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('m3u-url');
              resetMessages();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-medium border transition-all ${
              mode === 'm3u-url'
                ? 'border-purple-500/70 bg-purple-600/20 text-purple-200 shadow-dragon-glow'
                : 'border-obsidian-700 bg-obsidian-900 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>Lista .m3u URL</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('file');
              resetMessages();
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-medium border transition-all ${
              mode === 'file'
                ? 'border-purple-500/70 bg-purple-600/20 text-purple-200 shadow-dragon-glow'
                : 'border-obsidian-700 bg-obsidian-900 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FileUp className="w-3.5 h-3.5 shrink-0" />
            <span>Archivo .m3u</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5">
          {mode === 'url' ? (
            <form onSubmit={handleAddSingleUrl} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Nombre del canal
                </label>
                <input
                  type="text"
                  value={channelName}
                  onChange={(e) => setChannelName(e.target.value)}
                  placeholder="Ej. Canal Local HD"
                  className="w-full rounded-xl border border-obsidian-700 bg-obsidian-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  URL del stream HLS (solo HTTPS)
                </label>
                <input
                  type="url"
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="https://ejemplo.com/live/stream.m3u8"
                  className="w-full rounded-xl border border-obsidian-700 bg-obsidian-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 font-mono focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Categoría
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-obsidian-700 bg-obsidian-950 px-3.5 py-2.5 text-sm text-zinc-100 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                >
                  <option value="custom">Mi Lista</option>
                  {FEATURED_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors shadow-lg shadow-purple-600/25"
              >
                Guardar y reproducir canal
              </button>
            </form>
          ) : mode === 'm3u-url' ? (
            <form onSubmit={handleFetchM3UUrl} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  URL HTTPS de lista pública .m3u / .m3u8
                </label>
                <input
                  type="url"
                  value={m3uListUrl}
                  onChange={(e) => setM3uListUrl(e.target.value)}
                  placeholder="https://iptv-org.github.io/iptv/countries/jp.m3u"
                  className="w-full rounded-xl border border-obsidian-700 bg-obsidian-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 font-mono focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
                <p className="mt-1.5 text-[11px] text-zinc-500">
                  Se descarga y parsea directamente en tu navegador (solo lectura). Se filtran
                  automáticamente enlaces HTTP y entradas NSFW.
                </p>
              </div>

              <button
                type="submit"
                disabled={isFetchingList}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition-colors shadow-lg shadow-purple-600/25"
              >
                {isFetchingList && <Loader2 className="w-4 h-4 animate-spin" />}
                {isFetchingList ? 'Descargando y filtrando...' : 'Importar lista HTTPS'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-2xl border-2 border-dashed border-obsidian-700 hover:border-purple-500/70 bg-obsidian-950/60 p-7 text-center transition-colors"
              >
                <FileUp className="w-9 h-9 text-purple-400 mx-auto mb-2.5" />
                <p className="text-sm font-medium text-zinc-200">
                  Haz clic para seleccionar un archivo <span className="text-purple-400">.m3u</span>{' '}
                  o <span className="text-purple-400">.m3u8</span>
                </p>
                <p className="text-xs text-zinc-500 mt-1">
                  El archivo se lee con FileReader en tu equipo y se guarda en localStorage. Nunca se
                  envía a ningún servidor.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".m3u,.m3u8,application/x-mpegURL,audio/x-mpegurl,text/plain"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-purple-500/40 bg-purple-500/10 px-3.5 py-2.5 text-xs text-purple-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-purple-400" />
              <span>{info}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
