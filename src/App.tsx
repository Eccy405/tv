import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, Shield } from 'lucide-react';
import { ChannelGuide } from './components/ChannelGuide';
import { CustomStreamModal } from './components/CustomStreamModal';
import { DragonLogo } from './components/DragonLogo';
import { VideoPlayer } from './components/VideoPlayer';
import {
  clearCatalogCache,
  fetchIptvCatalog,
  LATAM_CODES,
  loadCustomChannels,
  loadFavorites,
  loadHiddenSessionChannels,
  loadLastChannel,
  saveCustomChannels,
  saveFavorites,
  saveHiddenSessionChannels,
  saveLastChannel,
} from './services/iptvService';
import {
  CountryFilter,
  CountryInfo,
  GuideTab,
  SleepTimerMinutes,
  TVChannel,
} from './types/tv';

export function App() {
  const [catalogChannels, setCatalogChannels] = useState<TVChannel[]>([]);
  const [countries, setCountries] = useState<CountryInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);

  // Estado persistente de usuario
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [customChannels, setCustomChannels] = useState<TVChannel[]>(() => loadCustomChannels());
  const [hiddenSessionIds, setHiddenSessionIds] = useState<string[]>(() =>
    loadHiddenSessionChannels(),
  );

  // Último canal visto restaurado en estado pausado
  const [activeChannel, setActiveChannel] = useState<TVChannel | null>(() => loadLastChannel());
  const [autoPlay, setAutoPlay] = useState(false);

  // Filtros y navegación
  const [activeTab, setActiveTab] = useState<GuideTab>('guide');
  const [countryFilter, setCountryFilter] = useState<CountryFilter>('CO');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);

  // Temporizador de apagado (Sleep Timer)
  const [sleepMinutes, setSleepMinutes] = useState<SleepTimerMinutes>(0);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  const loadCatalog = useCallback(async (forceRefresh = false) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      if (forceRefresh) {
        clearCatalogCache();
      }
      const data = await fetchIptvCatalog(forceRefresh);
      setCatalogChannels(data.channels);
      setCountries(data.countries);
      setFromCache(data.fromCache);

      // Si no había último canal guardado, preseleccionar el primer canal de Colombia en pausa
      setActiveChannel((prev) => {
        if (prev) return prev;
        const firstCo = data.channels.find((c) => c.country === 'CO');
        return firstCo ?? data.channels[0] ?? null;
      });
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Error al conectar con el catálogo público de iptv-org.',
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog(false);
  }, [loadCatalog]);

  // Cuenta regresiva del Sleep Timer
  useEffect(() => {
    if (sleepMinutes === 0) {
      setSleepRemainingSec(null);
      return;
    }
    setSleepRemainingSec(sleepMinutes * 60);
  }, [sleepMinutes]);

  useEffect(() => {
    if (sleepRemainingSec === null || sleepRemainingSec <= 0) return;
    const timer = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          setSleepMinutes(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sleepRemainingSec]);

  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);
  const hiddenSet = useMemo(() => new Set(hiddenSessionIds), [hiddenSessionIds]);

  const allCombinedChannels = useMemo(
    () => [...customChannels, ...catalogChannels],
    [customChannels, catalogChannels],
  );

  const japanCount = useMemo(
    () =>
      catalogChannels.filter(
        (ch) => !hiddenSet.has(ch.id) && (ch.country === 'JP' || ch.isJapan === true),
      ).length,
    [catalogChannels, hiddenSet],
  );

  // Lista filtrada según pestaña, país, categoría, búsqueda y canales ocultos
  const filteredChannels = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    let source: TVChannel[];
    if (activeTab === 'favorites') {
      source = allCombinedChannels.filter((c) => favoritesSet.has(c.id));
    } else if (activeTab === 'custom') {
      source = customChannels;
    } else {
      source = catalogChannels;
    }

    return source.filter((ch) => {
      if (hiddenSet.has(ch.id)) return false;

      if (activeTab === 'guide') {
        if (countryFilter === 'LATAM') {
          if (!LATAM_CODES.has(ch.country)) return false;
        } else if (countryFilter === 'JP') {
          if (ch.country !== 'JP' && !ch.isJapan) return false;
        } else if (countryFilter !== 'ALL') {
          if (ch.country !== countryFilter) return false;
        }

        if (categoryFilter !== 'all') {
          if (!ch.categories.includes(categoryFilter)) return false;
        }
      }

      if (query) {
        return ch.name.toLowerCase().includes(query);
      }
      return true;
    });
  }, [
    activeTab,
    allCombinedChannels,
    catalogChannels,
    customChannels,
    favoritesSet,
    hiddenSet,
    countryFilter,
    categoryFilter,
    searchQuery,
  ]);

  const handleSelectChannel = useCallback((channel: TVChannel) => {
    setActiveChannel(channel);
    setAutoPlay(true);
    saveLastChannel(channel);
  }, []);

  const handleStepChannel = useCallback(
    (direction: 1 | -1) => {
      if (filteredChannels.length === 0) return;
      const currentIdx = activeChannel
        ? filteredChannels.findIndex((c) => c.id === activeChannel.id)
        : -1;
      const nextIdx =
        currentIdx === -1
          ? 0
          : (currentIdx + direction + filteredChannels.length) % filteredChannels.length;
      handleSelectChannel(filteredChannels[nextIdx]);
    },
    [filteredChannels, activeChannel, handleSelectChannel],
  );

  // Atajos globales de Zapping: ArrowUp (CH-) / ArrowDown (CH+)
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

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleStepChannel(-1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleStepChannel(1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStepChannel]);

  const handleToggleFavorite = useCallback((channelId: string) => {
    setFavorites((prev) => {
      const next = prev.includes(channelId)
        ? prev.filter((id) => id !== channelId)
        : [channelId, ...prev];
      saveFavorites(next);
      return next;
    });
  }, []);

  const handleHideChannel = useCallback(
    (channelId: string) => {
      const nextHidden = hiddenSessionIds.includes(channelId)
        ? hiddenSessionIds
        : [...hiddenSessionIds, channelId];
      setHiddenSessionIds(nextHidden);
      saveHiddenSessionChannels(nextHidden);

      // Avanzar automáticamente al siguiente canal disponible
      const remaining = filteredChannels.filter((c) => c.id !== channelId);
      if (remaining.length > 0) {
        const currentIdx = filteredChannels.findIndex((c) => c.id === channelId);
        const nextChannel = remaining[currentIdx % remaining.length] ?? remaining[0];
        handleSelectChannel(nextChannel);
      } else {
        setActiveChannel(null);
      }
    },
    [hiddenSessionIds, filteredChannels, handleSelectChannel],
  );

  const handleRestoreHidden = useCallback(() => {
    setHiddenSessionIds([]);
    saveHiddenSessionChannels([]);
  }, []);

  const handleImportCustomChannels = useCallback(
    (incoming: TVChannel[], playFirst = false) => {
      setCustomChannels((prev) => {
        const existingUrls = new Set(prev.map((c) => c.streams[0]?.url));
        const uniqueIncoming = incoming.filter((c) => !existingUrls.has(c.streams[0]?.url));
        const merged = [...uniqueIncoming, ...prev];
        saveCustomChannels(merged);
        return merged;
      });
      setActiveTab('custom');
      if (playFirst && incoming[0]) {
        handleSelectChannel(incoming[0]);
      }
    },
    [handleSelectChannel],
  );

  const handleDeleteCustomChannel = useCallback(
    (channelId: string) => {
      setCustomChannels((prev) => {
        const next = prev.filter((c) => c.id !== channelId);
        saveCustomChannels(next);
        return next;
      });
      if (activeChannel?.id === channelId) {
        setActiveChannel(null);
        saveLastChannel(null);
      }
    },
    [activeChannel],
  );

  return (
    <div className="min-h-screen bg-obsidian-950 text-zinc-100 flex flex-col selection:bg-purple-600/40 selection:text-white">
      {/* Header minimalista Black Dragon */}
      <header className="sticky top-0 z-30 border-b border-obsidian-700/80 bg-obsidian-950/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <DragonLogo size={34} className="shrink-0" />
            <div className="leading-tight">
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-zinc-100 flex items-center gap-1.5">
                Black Dragon{' '}
                <span className="rounded-md bg-purple-600/20 border border-purple-500/40 px-1.5 py-0.5 text-[11px] font-extrabold text-purple-300 tracking-wider">
                  TV
                </span>
              </h1>
              <p className="hidden sm:flex items-center gap-1 text-[10px] text-zinc-500">
                <Shield className="w-3 h-3 text-purple-400" />
                Privada · Solo HTTPS · Cero anuncios
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCustomModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-600/15 hover:bg-purple-600/25 px-3 py-1.5 text-xs font-semibold text-purple-200 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Añadir M3U</span>
            </button>

            <button
              type="button"
              onClick={() => loadCatalog(true)}
              disabled={isLoading}
              title={
                fromCache
                  ? 'Catálogo cargado desde caché local (TTL 5 min). Haz clic para refrescar.'
                  : 'Refrescar catálogo de iptv-org'
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-obsidian-700 bg-obsidian-850 hover:border-purple-500/50 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-purple-400 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Refrescar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Layout Principal Responsive (Mobile-First) */}
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-3 py-3 sm:px-5 sm:py-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_420px] items-start">
          {/* Reproductor: sticky arriba en móvil, panorámico izquierda/centro en escritorio */}
          <div className="sticky top-14 z-20 bg-obsidian-950 pb-2 lg:static lg:bg-transparent lg:pb-0">
            <VideoPlayer
              channel={activeChannel}
              autoPlay={autoPlay}
              isFavorite={Boolean(activeChannel && favoritesSet.has(activeChannel.id))}
              onToggleFavorite={() => activeChannel && handleToggleFavorite(activeChannel.id)}
              onPrevChannel={() => handleStepChannel(-1)}
              onNextChannel={() => handleStepChannel(1)}
              onHideChannel={handleHideChannel}
              hasChannels={filteredChannels.length > 0}
              sleepMinutes={sleepMinutes}
              sleepRemainingSec={sleepRemainingSec}
              onSetSleepMinutes={setSleepMinutes}
              onPlaybackActivated={() => setAutoPlay(true)}
            />
          </div>

          {/* Guía rápida de canales / Zapping sidebar */}
          <ChannelGuide
            channels={filteredChannels}
            countries={countries}
            activeChannel={activeChannel}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            countryFilter={countryFilter}
            onCountryFilterChange={setCountryFilter}
            categoryFilter={categoryFilter}
            onCategoryFilterChange={setCategoryFilter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            favorites={favoritesSet}
            onToggleFavorite={handleToggleFavorite}
            onSelectChannel={handleSelectChannel}
            onDeleteCustomChannel={handleDeleteCustomChannel}
            onOpenCustomModal={() => setIsCustomModalOpen(true)}
            isLoading={isLoading}
            loadError={loadError}
            onRefreshCatalog={() => loadCatalog(true)}
            hiddenCount={hiddenSessionIds.length}
            onRestoreHidden={handleRestoreHidden}
            customCount={customChannels.length}
            favoritesCount={favorites.length}
            japanCount={japanCount}
          />
        </div>
      </main>

      {/* Modal de importación M3U / URL HTTPS 100% cliente */}
      <CustomStreamModal
        isOpen={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        onImportChannels={handleImportCustomChannels}
      />
    </div>
  );
}

export default App;
