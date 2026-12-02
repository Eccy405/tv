import {
  CatalogData,
  CategoryInfo,
  CountryInfo,
  M3UParseResult,
  RawIptvCategory,
  RawIptvChannel,
  RawIptvCountry,
  RawIptvStream,
  StreamOption,
  TVChannel,
} from '../types/tv';

const API_BASE = 'https://iptv-org.github.io/api';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

export const STORAGE_KEYS = {
  CATALOG_CACHE: 'bdtv_catalog_cache_v1',
  FAVORITES: 'bdtv_favorites_v1',
  CUSTOM_CHANNELS: 'bdtv_custom_channels_v1',
  LAST_CHANNEL: 'bdtv_last_channel_v1',
  HIDDEN_SESSION: 'bdtv_hidden_session_v1',
} as const;

export const LATAM_CODES = new Set<string>([
  'AR',
  'BO',
  'BR',
  'CL',
  'CO',
  'CR',
  'CU',
  'DO',
  'EC',
  'SV',
  'GT',
  'HN',
  'MX',
  'NI',
  'PA',
  'PY',
  'PE',
  'PR',
  'UY',
  'VE',
]);

export const FEATURED_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'news', label: 'Noticias' },
  { id: 'entertainment', label: 'Entretenimiento' },
  { id: 'music', label: 'Música' },
  { id: 'sports', label: 'Deportes' },
  { id: 'animation', label: 'Animación' },
  { id: 'culture', label: 'Cultura' },
  { id: 'documentary', label: 'Documentales' },
  { id: 'education', label: 'Educación' },
];

export const CATEGORY_LABELS_ES: Record<string, string> = {
  animation: 'Animación',
  auto: 'Motor',
  business: 'Negocios',
  classic: 'Clásicos',
  comedy: 'Comedia',
  cooking: 'Cocina',
  culture: 'Cultura',
  documentary: 'Documentales',
  education: 'Educación',
  entertainment: 'Entretenimiento',
  family: 'Familia',
  general: 'General',
  kids: 'Infantil',
  legislative: 'Legislativo',
  lifestyle: 'Estilo de vida',
  movies: 'Cine',
  music: 'Música',
  news: 'Noticias',
  outdoor: 'Aire libre',
  public: 'Público',
  relax: 'Relax',
  religious: 'Religioso',
  science: 'Ciencia',
  series: 'Series',
  shop: 'Compras',
  sports: 'Deportes',
  travel: 'Viajes',
  weather: 'Clima',
  custom: 'Mi Lista',
};

interface CompactChannel {
  i: string; // id
  n: string; // name
  c: string; // country
  g: string[]; // categories
  s: Array<[string, string?]>; // [url, quality?]
  j?: 1; // isJapan
}

interface StoredCatalogCache {
  timestamp: number;
  channels: CompactChannel[];
  countries: CountryInfo[];
  categories: CategoryInfo[];
}

/**
 * Valida estrictamente que la URL sea HTTPS válida.
 * Descarta http://, javascript:, data:, etc.
 */
export function isValidHttpsUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed.toLowerCase().startsWith('https://')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

function qualityScore(quality?: string | null): number {
  if (!quality) return 0;
  const match = quality.match(/(\d{3,4})p/i);
  return match ? parseInt(match[1], 10) : 0;
}

function toCompact(channel: TVChannel): CompactChannel {
  const compact: CompactChannel = {
    i: channel.id,
    n: channel.name,
    c: channel.country,
    g: channel.categories,
    s: channel.streams.map((st) => (st.quality ? [st.url, st.quality] : [st.url])),
  };
  if (channel.isJapan) {
    compact.j = 1;
  }
  return compact;
}

function fromCompact(c: CompactChannel): TVChannel {
  return {
    id: c.i,
    name: c.n,
    country: c.c,
    categories: c.g,
    streams: c.s.map(([url, quality]) => ({ url, quality: quality ?? null })),
    ...(c.j ? { isJapan: true } : {}),
  };
}

export function readCatalogCache(): CatalogData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CATALOG_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCatalogCache;
    if (!parsed || typeof parsed.timestamp !== 'number' || !Array.isArray(parsed.channels)) {
      return null;
    }
    const age = Date.now() - parsed.timestamp;
    if (age > CACHE_TTL_MS) {
      return null;
    }
    return {
      channels: parsed.channels.map(fromCompact),
      countries: parsed.countries,
      categories: parsed.categories,
      fetchedAt: parsed.timestamp,
      fromCache: true,
    };
  } catch {
    return null;
  }
}

function writeCatalogCache(data: CatalogData): void {
  try {
    const payload: StoredCatalogCache = {
      timestamp: data.fetchedAt,
      channels: data.channels.map(toCompact),
      countries: data.countries,
      categories: data.categories,
    };
    localStorage.setItem(STORAGE_KEYS.CATALOG_CACHE, JSON.stringify(payload));
  } catch {
    // Si localStorage excede la cuota en un dispositivo con límite estricto,
    // limpiamos solo el caché previo y seguimos funcionando en memoria sin romper la app.
    try {
      localStorage.removeItem(STORAGE_KEYS.CATALOG_CACHE);
    } catch {
      // ignore
    }
  }
}

export function clearCatalogCache(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.CATALOG_CACHE);
  } catch {
    // ignore
  }
}

/**
 * Descarga, cruza y filtra el catálogo público de iptv-org.
 * - Solo canales con al menos 1 stream HTTPS válido.
 * - Excluye estrictamente canales con is_nsfw: true.
 * - No conserva ni solicita URLs de logos externos.
 * - Caché local de 5 minutos en localStorage.
 */
export async function fetchIptvCatalog(forceRefresh = false): Promise<CatalogData> {
  if (!forceRefresh) {
    const cached = readCatalogCache();
    if (cached) {
      return cached;
    }
  }

  const [channelsRes, streamsRes, countriesRes, categoriesRes] = await Promise.all([
    fetch(`${API_BASE}/channels.json`, { cache: 'no-cache' }),
    fetch(`${API_BASE}/streams.json`, { cache: 'no-cache' }),
    fetch(`${API_BASE}/countries.json`, { cache: 'no-cache' }),
    fetch(`${API_BASE}/categories.json`, { cache: 'no-cache' }),
  ]);

  if (!channelsRes.ok || !streamsRes.ok || !countriesRes.ok || !categoriesRes.ok) {
    throw new Error('No se pudo descargar el catálogo de iptv-org.');
  }

  const [rawChannels, rawStreams, rawCountries, rawCategories]: [
    RawIptvChannel[],
    RawIptvStream[],
    RawIptvCountry[],
    RawIptvCategory[],
  ] = await Promise.all([
    channelsRes.json(),
    streamsRes.json(),
    countriesRes.json(),
    categoriesRes.json(),
  ]);

  // 1. Indexar únicamente streams HTTPS válidos agrupados por channel ID
  const streamsByChannel = new Map<string, StreamOption[]>();
  const seenUrlsPerChannel = new Map<string, Set<string>>();

  for (const stream of rawStreams) {
    if (!stream.channel || !stream.url) continue;
    if (!isValidHttpsUrl(stream.url)) continue;

    const cleanUrl = stream.url.trim();
    let seen = seenUrlsPerChannel.get(stream.channel);
    if (!seen) {
      seen = new Set<string>();
      seenUrlsPerChannel.set(stream.channel, seen);
    }
    if (seen.has(cleanUrl)) continue;
    seen.add(cleanUrl);

    const list = streamsByChannel.get(stream.channel) ?? [];
    list.push({
      url: cleanUrl,
      quality: stream.quality ?? null,
    });
    streamsByChannel.set(stream.channel, list);
  }

  // 2. Identificar redes japonesas y cruzar con channels.json excluyendo NSFW y canales sin stream HTTPS
  const jpNetworks = new Set<string>();
  for (const ch of rawChannels) {
    if (ch.country?.toUpperCase() === 'JP' && ch.network && ch.network.trim()) {
      jpNetworks.add(ch.network.trim().toLowerCase());
    }
  }

  const isJapanChannel = (ch: RawIptvChannel): boolean => {
    if (ch.country?.toUpperCase() === 'JP') return true;
    if (ch.subdivision?.toUpperCase().startsWith('JP')) return true;
    if (ch.network && jpNetworks.has(ch.network.trim().toLowerCase())) return true;
    if (
      Array.isArray(ch.broadcast_area) &&
      ch.broadcast_area.some((area) => {
        const u = area.trim().toUpperCase();
        return u === 'JP' || u === 'C/JP' || u.startsWith('S/JP-') || u.endsWith('/JP');
      })
    ) {
      return true;
    }
    return false;
  };

  const countryCounts = new Map<string, number>();
  const mergedChannels: TVChannel[] = [];

  for (const ch of rawChannels) {
    if (!ch.id || !ch.name) continue;
    if (ch.is_nsfw === true) continue;

    const channelStreams = streamsByChannel.get(ch.id);
    if (!channelStreams || channelStreams.length === 0) continue;

    // Ordenar streams: preferir .m3u8 y mayor resolución conocida
    channelStreams.sort((a, b) => {
      const aM3u8 = a.url.toLowerCase().includes('.m3u8') ? 1 : 0;
      const bM3u8 = b.url.toLowerCase().includes('.m3u8') ? 1 : 0;
      if (aM3u8 !== bM3u8) return bM3u8 - aM3u8;
      return qualityScore(b.quality) - qualityScore(a.quality);
    });

    const japanFlag = isJapanChannel(ch);
    const countryCode = (ch.country || (japanFlag ? 'JP' : 'INT')).toUpperCase();
    countryCounts.set(countryCode, (countryCounts.get(countryCode) ?? 0) + 1);

    mergedChannels.push({
      id: ch.id,
      name: ch.name.trim(),
      country: countryCode,
      categories: Array.isArray(ch.categories)
        ? ch.categories.map((cat) => cat.toLowerCase())
        : [],
      // Conservar todos los streams HTTPS disponibles para fallback automático y selección
      streams: channelStreams,
      ...(japanFlag ? { isJapan: true } : {}),
    });
  }

  // Orden alfabético limpio
  mergedChannels.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));

  // 3. Construir lista de países con canales activos
  const countries: CountryInfo[] = rawCountries
    .filter((c) => (countryCounts.get(c.code.toUpperCase()) ?? 0) > 0)
    .map((c) => {
      const code = c.code.toUpperCase();
      return {
        code,
        name: c.name,
        flag: c.flag ?? '',
        channelCount: countryCounts.get(code) ?? 0,
      };
    })
    .sort((a, b) => {
      if (a.code === 'CO') return -1;
      if (b.code === 'CO') return 1;
      if (a.code === 'JP') return -1;
      if (b.code === 'JP') return 1;
      return a.name.localeCompare(b.name, 'es');
    });

  const categories: CategoryInfo[] = rawCategories.map((cat) => ({
    id: cat.id.toLowerCase(),
    name: CATEGORY_LABELS_ES[cat.id.toLowerCase()] ?? cat.name,
  }));

  const result: CatalogData = {
    channels: mergedChannels,
    countries,
    categories,
    fetchedAt: Date.now(),
    fromCache: false,
  };

  writeCatalogCache(result);
  return result;
}

const NSFW_PATTERN = /\b(nsfw|xxx|adult|porn|hentai|18\+)\b/i;

/**
 * Parsea un archivo M3U / M3U8 100% en cliente.
 * Descarta cualquier stream que no empiece por https:// y entradas NSFW.
 */
export function parseM3UContent(content: string): M3UParseResult {
  const lines = content.split(/\r?\n/);
  const channels: TVChannel[] = [];
  let skippedNonHttps = 0;
  let skippedNsfw = 0;

  let pendingName: string | null = null;
  let pendingGroup: string | null = null;
  let pendingNsfw = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.toUpperCase().startsWith('#EXTINF')) {
      // Extraer group-title si existe
      const groupMatch = line.match(/group-title="([^"]+)"/i);
      pendingGroup = groupMatch ? groupMatch[1].trim().toLowerCase() : null;

      // Nombre después de la última coma
      const commaIndex = line.lastIndexOf(',');
      if (commaIndex !== -1 && commaIndex < line.length - 1) {
        pendingName = line.slice(commaIndex + 1).trim();
      } else {
        const tvgNameMatch = line.match(/tvg-name="([^"]+)"/i);
        pendingName = tvgNameMatch ? tvgNameMatch[1].trim() : null;
      }

      pendingNsfw =
        /tvg-nsfw="true"/i.test(line) ||
        (pendingGroup ? NSFW_PATTERN.test(pendingGroup) : false) ||
        (pendingName ? NSFW_PATTERN.test(pendingName) : false);
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    if (pendingNsfw) {
      skippedNsfw += 1;
      pendingName = null;
      pendingGroup = null;
      pendingNsfw = false;
      continue;
    }

    // Es una URL candidata
    if (!isValidHttpsUrl(line)) {
      if (line.toLowerCase().startsWith('http://')) {
        skippedNonHttps += 1;
      }
      pendingName = null;
      pendingGroup = null;
      pendingNsfw = false;
      continue;
    }

    const fallbackName = (() => {
      try {
        const u = new URL(line);
        const seg = u.pathname.split('/').filter(Boolean).pop();
        return seg ? seg.replace(/\.m3u8?$/i, '') : u.hostname;
      } catch {
        return `Canal Personalizado ${channels.length + 1}`;
      }
    })();

    const name = pendingName || fallbackName;
    const category = pendingGroup && CATEGORY_LABELS_ES[pendingGroup] ? pendingGroup : 'custom';

    channels.push({
      id: `custom-${Date.now()}-${channels.length}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      country: 'CUSTOM',
      categories: [category],
      streams: [{ url: line }],
      isCustom: true,
    });

    pendingName = null;
    pendingGroup = null;
    pendingNsfw = false;
  }

  return { channels, skippedNonHttps, skippedNsfw };
}

/**
 * Descarga y parsea una lista .m3u pública directamente en el navegador.
 * Rechaza cualquier URL que no sea HTTPS.
 */
export async function fetchAndParseM3UUrl(m3uUrl: string): Promise<M3UParseResult> {
  const cleanUrl = m3uUrl.trim();
  if (!isValidHttpsUrl(cleanUrl)) {
    throw new Error('Por seguridad, solo se permiten URLs HTTPS válidas (https://...).');
  }

  const response = await fetch(cleanUrl, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`No se pudo descargar la lista M3U (HTTP ${response.status}).`);
  }

  const text = await response.text();
  if (!text.trim()) {
    throw new Error('La lista descargada está vacía.');
  }

  return parseM3UContent(text);
}

// --- Helpers de persistencia local ---

export function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FAVORITES);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFavorites(ids: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function loadCustomChannels(): TVChannel[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_CHANNELS);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // Re-validar HTTPS al cargar por seguridad
    return parsed.filter(
      (ch): ch is TVChannel =>
        Boolean(ch && typeof ch.id === 'string' && typeof ch.name === 'string' && Array.isArray(ch.streams)) &&
        ch.streams.some((s: StreamOption) => isValidHttpsUrl(s.url)),
    );
  } catch {
    return [];
  }
}

export function saveCustomChannels(channels: TVChannel[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CUSTOM_CHANNELS, JSON.stringify(channels));
  } catch {
    // ignore
  }
}

export function loadLastChannel(): TVChannel | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LAST_CHANNEL);
    if (!raw) return null;
    const ch = JSON.parse(raw) as TVChannel;
    if (!ch || !ch.id || !Array.isArray(ch.streams) || ch.streams.length === 0) return null;
    if (!isValidHttpsUrl(ch.streams[0].url)) return null;
    return ch;
  } catch {
    return null;
  }
}

export function saveLastChannel(channel: TVChannel | null): void {
  try {
    if (!channel) {
      localStorage.removeItem(STORAGE_KEYS.LAST_CHANNEL);
      return;
    }
    localStorage.setItem(STORAGE_KEYS.LAST_CHANNEL, JSON.stringify(channel));
  } catch {
    // ignore
  }
}

export function loadHiddenSessionChannels(): string[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.HIDDEN_SESSION);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveHiddenSessionChannels(ids: string[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEYS.HIDDEN_SESSION, JSON.stringify(ids));
  } catch {
    // ignore
  }
}
