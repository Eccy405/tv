import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Compass,
  EyeOff,
  Film,
  Globe,
  GraduationCap,
  Heart,
  ListPlus,
  Music,
  Newspaper,
  Palette,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Tv,
  X,
} from 'lucide-react';
import {
  ADULT_CATEGORY_ID,
  CATEGORY_LABELS_ES,
  FEATURED_CATEGORIES,
  isAdultChannel,
} from '../services/iptvService';
import {
  CountryFilter,
  CountryInfo,
  GuideTab,
  QuickCountryCounts,
  TVChannel,
} from '../types/tv';

interface ChannelGuideProps {
  channels: TVChannel[];
  countries: CountryInfo[];
  activeChannel: TVChannel | null;
  activeTab: GuideTab;
  onTabChange: (tab: GuideTab) => void;
  countryFilter: CountryFilter;
  onCountryFilterChange: (filter: CountryFilter) => void;
  categoryFilter: string;
  onCategoryFilterChange: (category: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  favorites: Set<string>;
  onToggleFavorite: (channelId: string) => void;
  onSelectChannel: (channel: TVChannel) => void;
  onDeleteCustomChannel: (channelId: string) => void;
  onOpenCustomModal: () => void;
  isLoading: boolean;
  loadError: string | null;
  onRefreshCatalog: () => void;
  hiddenCount: number;
  failedCount: number;
  hideFailedInSession: boolean;
  onToggleHideFailed: () => void;
  onRestoreHidden: () => void;
  customCount: number;
  favoritesCount: number;
  quickCountryCounts: QuickCountryCounts;
}

const PAGE_SIZE = 40;

const QUICK_COUNTRIES: Array<{ id: keyof QuickCountryCounts; label: string }> = [
  { id: 'CO', label: '🇨🇴 Colombia' },
  { id: 'JP', label: '🇯🇵 Japón' },
  { id: 'LATAM', label: '🌎 Latam' },
  { id: 'ES', label: '🇪🇸 España' },
  { id: 'US', label: '🇺🇸 EE.UU.' },
  { id: 'ALL', label: '🌐 Todos' },
];

const BADGE_GRADIENTS = [
  'from-purple-900/70 via-obsidian-800 to-obsidian-950 border-purple-500/40',
  'from-violet-900/70 via-obsidian-800 to-obsidian-950 border-violet-500/40',
  'from-fuchsia-950/80 via-obsidian-800 to-obsidian-950 border-purple-600/40',
  'from-indigo-950/80 via-obsidian-800 to-obsidian-950 border-purple-500/35',
  'from-purple-950/90 via-obsidian-850 to-obsidian-950 border-violet-400/40',
];

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function getChannelInitials(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\sáéíóúñÁÉÍÓÚÑ]/g, ' ').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'TV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function CategoryIcon({ category, className = 'w-3 h-3' }: { category?: string; className?: string }) {
  switch (category) {
    case 'news':
      return <Newspaper className={className} />;
    case 'entertainment':
    case 'movies':
    case 'series':
      return <Film className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'sports':
      return <Trophy className={className} />;
    case 'animation':
    case 'kids':
      return <Sparkles className={className} />;
    case 'culture':
      return <Palette className={className} />;
    case 'documentary':
    case 'science':
      return <Compass className={className} />;
    case 'education':
      return <GraduationCap className={className} />;
    case 'custom':
      return <Radio className={className} />;
    default:
      return <Tv className={className} />;
  }
}

/**
 * Carrusel horizontal limpio sin scrollbar nativo y con flechas discretas Black Dragon.
 */
function HorizontalCarousel({
  children,
  ariaLabel,
}: {
  children: React.ReactNode;
  ariaLabel: string;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateScrollEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateScrollEdges();

    el.addEventListener('scroll', updateScrollEdges, { passive: true });
    window.addEventListener('resize', updateScrollEdges);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateScrollEdges);
      observer.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', updateScrollEdges);
      window.removeEventListener('resize', updateScrollEdges);
      observer?.disconnect();
    };
  }, [updateScrollEdges, children]);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className="relative group/carousel">
      {canLeft && (
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center bg-gradient-to-r from-obsidian-900 via-obsidian-900/95 to-transparent pr-4">
          <button
            type="button"
            onClick={() => scrollByAmount(-170)}
            aria-label={`Desplazar ${ariaLabel} a la izquierda`}
            className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-lg border border-obsidian-700 bg-obsidian-950/90 text-zinc-400 hover:border-purple-500/60 hover:text-purple-300 transition-colors shadow-md"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div
        ref={scrollRef}
        aria-label={ariaLabel}
        className="flex items-center gap-1.5 overflow-x-auto scrollbar-none scroll-smooth"
      >
        {children}
      </div>

      {canRight && (
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center bg-gradient-to-l from-obsidian-900 via-obsidian-900/95 to-transparent pl-4">
          <button
            type="button"
            onClick={() => scrollByAmount(170)}
            aria-label={`Desplazar ${ariaLabel} a la derecha`}
            className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-lg border border-obsidian-700 bg-obsidian-950/90 text-zinc-400 hover:border-purple-500/60 hover:text-purple-300 transition-colors shadow-md"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export const ChannelGuide: React.FC<ChannelGuideProps> = ({
  channels,
  countries,
  activeChannel,
  activeTab,
  onTabChange,
  countryFilter,
  onCountryFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  searchQuery,
  onSearchChange,
  favorites,
  onToggleFavorite,
  onSelectChannel,
  onDeleteCustomChannel,
  onOpenCustomModal,
  isLoading,
  loadError,
  onRefreshCatalog,
  hiddenCount,
  failedCount,
  hideFailedInSession,
  onToggleHideFailed,
  onRestoreHidden,
  customCount,
  favoritesCount,
  quickCountryCounts,
}) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Reiniciar paginación al cambiar filtros o pestaña
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeTab, countryFilter, categoryFilter, searchQuery]);

  const isAdultView = activeTab === 'guide' && categoryFilter === ADULT_CATEGORY_ID;

  // Barrera de aislamiento en capa de vista: adultos solo visibles dentro de Adultos (+18)
  const safeChannels = useMemo(
    () =>
      channels.filter((ch) => (isAdultView ? isAdultChannel(ch) : !isAdultChannel(ch))),
    [channels, isAdultView],
  );

  const visibleChannels = useMemo(
    () => safeChannels.slice(0, visibleCount),
    [safeChannels, visibleCount],
  );

  const hasMore = visibleCount < safeChannels.length;

  const isQuickCountry = QUICK_COUNTRIES.some((q) => q.id === countryFilter);

  return (
    <aside className="flex flex-col rounded-2xl border border-obsidian-700 bg-obsidian-850/95 overflow-hidden lg:h-[calc(100vh-5.5rem)]">
      {/* Pestañas superiores */}
      <div className="grid grid-cols-3 border-b border-obsidian-700 bg-obsidian-900/90 p-1.5 gap-1">
        <button
          type="button"
          onClick={() => onTabChange('guide')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all ${
            activeTab === 'guide'
              ? 'bg-purple-600/25 text-purple-200 border border-purple-500/50 shadow-dragon-glow'
              : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
          }`}
        >
          <Tv className="w-3.5 h-3.5" />
          Guía
        </button>

        <button
          type="button"
          onClick={() => onTabChange('favorites')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all ${
            activeTab === 'favorites'
              ? 'bg-purple-600/25 text-purple-200 border border-purple-500/50 shadow-dragon-glow'
              : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
          }`}
        >
          <Heart className="w-3.5 h-3.5" />
          Favoritos
          {favoritesCount > 0 && (
            <span className="rounded-full bg-purple-500/25 px-1.5 py-0.2 text-[10px] text-purple-300">
              {favoritesCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onTabChange('custom')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all ${
            activeTab === 'custom'
              ? 'bg-purple-600/25 text-purple-200 border border-purple-500/50 shadow-dragon-glow'
              : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
          }`}
        >
          <ListPlus className="w-3.5 h-3.5" />
          Mis M3U
          {customCount > 0 && (
            <span className="rounded-full bg-purple-500/25 px-1.5 py-0.2 text-[10px] text-purple-300">
              {customCount}
            </span>
          )}
        </button>
      </div>

      {/* Buscador y Filtros */}
      <div className="border-b border-obsidian-700 p-3 space-y-2.5 bg-obsidian-900/50">
        {/* Search bar */}
        <div className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar canal..."
              className="w-full rounded-xl border border-obsidian-700 bg-obsidian-950 pl-9 pr-8 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenCustomModal}
            title="Añadir URL .m3u8 o archivo .m3u local"
            className="flex items-center gap-1 rounded-xl border border-purple-500/40 bg-purple-600/15 hover:bg-purple-600/30 px-2.5 py-2 text-xs font-medium text-purple-200 transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">M3U</span>
          </button>
        </div>

        {/* Filtros de país y categoría (solo en pestaña Guía) */}
        {activeTab === 'guide' && (
          <>
            {/* Países rápidos con conteo real (Carrusel limpio con flechas) */}
            <HorizontalCarousel ariaLabel="países rápidos">
              {QUICK_COUNTRIES.map((qc) => (
                <button
                  key={qc.id}
                  type="button"
                  onClick={() => onCountryFilterChange(qc.id)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                    countryFilter === qc.id
                      ? 'border-purple-500 bg-purple-600/25 text-purple-100'
                      : 'border-obsidian-700 bg-obsidian-950/70 text-zinc-400 hover:text-zinc-200 hover:border-purple-500/40'
                  }`}
                >
                  {qc.label}{' '}
                  <span className="text-[10px] opacity-75">({quickCountryCounts[qc.id]})</span>
                </button>
              ))}
            </HorizontalCarousel>

            {/* Selector completo de país */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Globe className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
                <select
                  value={isQuickCountry ? '' : countryFilter}
                  onChange={(e) => {
                    if (e.target.value) onCountryFilterChange(e.target.value);
                  }}
                  aria-label="Seleccionar otro país"
                  className="w-full rounded-lg border border-obsidian-700 bg-obsidian-950 pl-8 pr-2 py-1.5 text-[11px] text-zinc-300 focus:border-purple-500 focus:outline-none"
                >
                  <option value="">Otro país ({countries.length} disponibles)...</option>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag ? `${c.flag} ` : ''}
                      {c.name} ({c.channelCount})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Categorías destacadas (Carrusel limpio con flechas; Adultos +18 al final) */}
            <HorizontalCarousel ariaLabel="categorías">
              {FEATURED_CATEGORIES.map((cat) => {
                const isAdultPill = cat.id === ADULT_CATEGORY_ID;
                const isSelected = categoryFilter === cat.id;
                const pillStyle = isAdultPill
                  ? isSelected
                    ? 'border-red-500/80 bg-red-950/55 text-red-200'
                    : 'border-amber-700/45 bg-amber-950/25 text-amber-300/80 hover:border-red-500/60 hover:text-red-200'
                  : isSelected
                    ? 'border-purple-500/80 bg-purple-600/20 text-purple-200'
                    : 'border-obsidian-700/80 bg-obsidian-950/50 text-zinc-400 hover:text-zinc-200 hover:border-purple-500/40';

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onCategoryFilterChange(cat.id)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors ${pillStyle}`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </HorizontalCarousel>
          </>
        )}

        {/* Barra de estado de la lista + filtro de caídos/bloqueados */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 pt-0.5">
          <span>
            {safeChannels.length} {safeChannels.length === 1 ? 'canal' : 'canales'} HTTPS
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleHideFailed}
              title="Ocultar automáticamente canales que den error 404, 403 o CORS durante esta sesión"
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                hideFailedInSession
                  ? 'border-purple-500/50 bg-purple-600/15 text-purple-200'
                  : 'border-obsidian-700 bg-obsidian-950/70 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <EyeOff className="w-3 h-3" />
              Ocultar caídos{failedCount > 0 ? ` (${failedCount})` : ''}
            </button>

            {(hiddenCount > 0 || failedCount > 0) && (
              <button
                type="button"
                onClick={onRestoreHidden}
                className="text-[10px] text-purple-400 hover:text-purple-300 transition-colors"
              >
                Restaurar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Lista de Canales */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5 scrollbar-thin min-h-[320px]">
        {isLoading && channels.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <RefreshCw className="w-7 h-7 text-purple-400 animate-spin mb-3" />
            <p className="text-sm font-medium text-zinc-200">Cargando catálogo IPTV...</p>
            <p className="text-xs text-zinc-500 mt-1">
              Filtrando canales públicos HTTPS y excluyendo contenido NSFW.
            </p>
          </div>
        ) : loadError && activeTab === 'guide' && channels.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center px-4">
            <p className="text-sm text-red-300 font-medium">{loadError}</p>
            <button
              type="button"
              onClick={onRefreshCatalog}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reintentar carga
            </button>
          </div>
        ) : channels.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center px-4">
            <Tv className="w-8 h-8 text-zinc-600 mb-2.5" />
            <p className="text-sm font-medium text-zinc-300">
              {activeTab === 'favorites'
                ? 'Aún no tienes canales favoritos'
                : activeTab === 'custom'
                  ? 'No has añadido listas M3U todavía'
                  : 'No se encontraron canales con estos filtros'}
            </p>
            <p className="text-xs text-zinc-500 mt-1">
              {activeTab === 'favorites'
                ? 'Toca el corazón en cualquier canal para guardarlo aquí.'
                : activeTab === 'custom'
                  ? 'Agrega una URL .m3u8 HTTPS o importa un archivo .m3u local.'
                  : 'Prueba cambiar el país, la categoría o el texto de búsqueda.'}
            </p>
            {activeTab === 'custom' && (
              <button
                type="button"
                onClick={onOpenCustomModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
              >
                <Plus className="w-4 h-4" />
                Añadir canal o archivo .m3u
              </button>
            )}
          </div>
        ) : (
          <>
            {visibleChannels.map((channel, index) => {
              const isActive = activeChannel?.id === channel.id;
              const isFav = favorites.has(channel.id);
              const primaryCategory = channel.categories[0];
              const categoryLabel = primaryCategory
                ? CATEGORY_LABELS_ES[primaryCategory] ?? primaryCategory
                : 'TV Abierta';
              const badgeStyle = BADGE_GRADIENTS[hashString(channel.id) % BADGE_GRADIENTS.length];
              const initials = getChannelInitials(channel.name);

              return (
                <div
                  key={channel.id}
                  onClick={() => onSelectChannel(channel)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectChannel(channel);
                    }
                  }}
                  className={`group flex items-center gap-3 rounded-xl border p-2.5 cursor-pointer transition-all ${
                    isActive
                      ? 'border-purple-500/80 bg-purple-600/15 shadow-dragon-ring'
                      : 'border-obsidian-700/70 bg-obsidian-900/60 hover:border-purple-500/40 hover:bg-obsidian-800/80'
                  }`}
                >
                  {/* Avatar determinista 100% local (CERO imágenes externas) */}
                  <div
                    className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${badgeStyle}`}
                  >
                    <span className="text-xs font-bold tracking-wider text-zinc-100">
                      {initials}
                    </span>
                    <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-obsidian-700 bg-obsidian-950 text-purple-400">
                      <CategoryIcon category={primaryCategory} className="w-2.5 h-2.5" />
                    </span>
                  </div>

                  {/* Información del canal */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-zinc-500">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <p
                        className={`truncate text-xs font-semibold ${
                          isActive ? 'text-purple-200' : 'text-zinc-100 group-hover:text-white'
                        }`}
                      >
                        {channel.name}
                      </p>
                      {channel.isVerified && (
                        <span
                          title="Señal curada y verificada (Free-TV/IPTV)"
                          className="shrink-0 inline-flex items-center gap-0.5 rounded-full border border-purple-500/40 bg-purple-600/15 px-1.5 py-0.2 text-[9px] font-semibold text-purple-200"
                        >
                          <BadgeCheck className="w-2.5 h-2.5 text-purple-400" />
                          Verificado
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-zinc-400">
                      <span className="rounded bg-obsidian-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300 border border-obsidian-700/70">
                        {channel.isCustom ? 'M3U' : channel.country}
                      </span>
                      <span className="truncate">{categoryLabel}</span>
                      {isActive && (
                        <span className="ml-auto inline-flex items-center gap-1 text-purple-400 font-semibold">
                          <span className="h-1.5 w-1.5 rounded-full bg-purple-400 animate-pulse" />
                          EN VIVO
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Acciones rápidas */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(channel.id);
                      }}
                      title={isFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                      aria-label={isFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                      className={`rounded-lg p-1.5 transition-colors ${
                        isFav
                          ? 'text-purple-400 bg-purple-500/15 hover:bg-purple-500/25'
                          : 'text-zinc-500 hover:text-zinc-200 hover:bg-obsidian-700/60'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-purple-400' : ''}`} />
                    </button>

                    {channel.isCustom && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomChannel(channel.id);
                        }}
                        title="Eliminar canal personalizado"
                        aria-label="Eliminar canal personalizado"
                        className="rounded-lg p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {hasMore && (
              <div className="pt-2 pb-1">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="w-full rounded-xl border border-obsidian-700 bg-obsidian-900 hover:border-purple-500/50 hover:bg-obsidian-800 py-2.5 text-xs font-semibold text-purple-300 transition-colors"
                >
                  Cargar más ({Math.min(PAGE_SIZE, safeChannels.length - visibleCount)} de{' '}
                  {safeChannels.length - visibleCount} restantes)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
