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
const FREE_TV_PLAYLIST_URL = 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos
const CACHE_SCHEMA_VERSION = 4;

export const ADULT_CATEGORY_ID = 'adult';
export const ADULT_CATEGORY_LABEL = 'Adultos (+18)';

export const STORAGE_KEYS = {
  CATALOG_CACHE: 'bdtv_catalog_cache_v1',
  FAVORITES: 'bdtv_favorites_v1',
  CUSTOM_CHANNELS: 'bdtv_custom_channels_v1',
  LAST_CHANNEL: 'bdtv_last_channel_v1',
  HIDDEN_SESSION: 'bdtv_hidden_session_v1',
  FAILED_SESSION: 'bdtv_failed_session_v1',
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
  { id: 'verified', label: 'Verificados' },
  { id: 'animation', label: 'Anime / Animación' },
  { id: 'movies', label: 'Cine y Series' },
  { id: 'news', label: 'Noticias' },
  { id: 'music', label: 'Música' },
  { id: 'sports', label: 'Deportes' },
  { id: 'entertainment', label: 'Entretenimiento' },
  { id: 'culture', label: 'Cultura' },
  { id: 'documentary', label: 'Documentales' },
  { id: 'education', label: 'Educación' },
  { id: ADULT_CATEGORY_ID, label: ADULT_CATEGORY_LABEL },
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
  adult: 'Adultos (+18)',
};

interface CompactChannel {
  i: string; // id
  n: string; // name
  c: string; // country
  g: string[]; // categories
  s: Array<[string, string?]>; // [url, quality?]
  j?: 1; // isJapan
  co?: 1; // isColombia
  v?: 1; // isVerified (Free-TV/IPTV)
  a?: 1; // isAdult (+18)
}

interface StoredCatalogCache {
  schemaVersion?: number;
  timestamp: number;
  channels: CompactChannel[];
  countries: CountryInfo[];
  categories: CategoryInfo[];
}

export const NSFW_KEYWORD_PATTERN =
  /\b(xxx|adult|adults|porn|porno|erotic|erotica|18\+|playboy|penthouse|hustler|venus|sex|sexy|brazzers|vivid|private|hot\s*tv|hentai|nsfw)\b/i;

const NSFW_BLOCKED_CATEGORIES = new Set(['xxx', 'adult', 'erotic', 'nsfw', 'adultos (+18)']);

/**
 * Clasifica si un canal corresponde a contenido adulto (+18)
 * por flag is_nsfw, categoría adulta o palabras clave explícitas en nombre/grupo.
 */
export function isAdultChannel(input: {
  name: string;
  categories?: string[];
  is_nsfw?: boolean;
  isAdult?: boolean;
  group?: string | null;
}): boolean {
  if (input.isAdult === true || input.is_nsfw === true) return true;
  if (
    Array.isArray(input.categories) &&
    input.categories.some((cat) => NSFW_BLOCKED_CATEGORIES.has(cat.trim().toLowerCase()))
  ) {
    return true;
  }
  if (NSFW_KEYWORD_PATTERN.test(input.name)) return true;
  if (input.group && NSFW_KEYWORD_PATTERN.test(input.group)) return true;
  return false;
}

/**
 * Barrera estricta anti-NSFW para vistas normales.
 */
export function isSafeChannel(input: {
  name: string;
  categories?: string[];
  is_nsfw?: boolean;
  isAdult?: boolean;
  group?: string | null;
}): boolean {
  return !isAdultChannel(input);
}

const CURATED_OPEN_CORS_PATTERNS: RegExp[] = [
  /\bsenal\s*colombia\b/i,
  /\bcanal\s*institucional\b/i,
  /\bteleantioquia\b/i,
  /\btelepacifico\b/i,
  /\bcanal\s*capital\b/i,
  /\bdw\s*espanol\b/i,
  /\bfrance\s*24\b/i,
  /\bnhk\s*world\b/i,
];

function isCuratedOpenCorsChannel(name: string): boolean {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return CURATED_OPEN_CORS_PATTERNS.some((pattern) => pattern.test(normalized));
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
  if (channel.isJapan) compact.j = 1;
  if (channel.isColombia) compact.co = 1;
  if (channel.isVerified) compact.v = 1;
  if (channel.isAdult) compact.a = 1;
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
    ...(c.co ? { isColombia: true } : {}),
    ...(c.v ? { isVerified: true } : {}),
    ...(c.a ? { isAdult: true } : {}),
  };
}

export function readCatalogCache(): CatalogData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CATALOG_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCatalogCache;
    if (
      !parsed ||
      parsed.schemaVersion !== CACHE_SCHEMA_VERSION ||
      typeof parsed.timestamp !== 'number' ||
      !Array.isArray(parsed.channels)
    ) {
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
      schemaVersion: CACHE_SCHEMA_VERSION,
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

const COUNTRY_ALIASES: Record<string, string> = {
  usa: 'US',
  'united states': 'US',
  'united states of america': 'US',
  uk: 'GB',
  'united kingdom': 'GB',
  'great britain': 'GB',
  'south korea': 'KR',
  korea: 'KR',
  'czech republic': 'CZ',
  czechia: 'CZ',
  russia: 'RU',
  taiwan: 'TW',
  'hong kong': 'HK',
  international: 'INT',
  colombia: 'CO',
  japan: 'JP',
  japón: 'JP',
  spain: 'ES',
  españa: 'ES',
  mexico: 'MX',
  méxico: 'MX',
  argentina: 'AR',
  chile: 'CL',
  peru: 'PE',
  perú: 'PE',
  venezuela: 'VE',
  brazil: 'BR',
  brasil: 'BR',
  ecuador: 'EC',
  uruguay: 'UY',
  paraguay: 'PY',
  bolivia: 'BO',
  panama: 'PA',
  panamá: 'PA',
  'costa rica': 'CR',
  'dominican republic': 'DO',
  guatemala: 'GT',
  honduras: 'HN',
  'el salvador': 'SV',
  nicaragua: 'NI',
  cuba: 'CU',
  'puerto rico': 'PR',
};

function normalizeChannelName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(1080p|720p|480p|360p|fhd|uhd|4k|hd|sd)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return base || name.toLowerCase().trim();
}

function inferCategoriesFromName(name: string): string[] {
  const n = name.toLowerCase();
  if (/\b(news|noticias|24h|cnn|bbc|nhk world|france 24|euronews|dw|al jazeera|rtve 24)\b/.test(n)) {
    return ['news'];
  }
  if (/\b(anime|animax|cartoon|kids|infantil|clan|boing|toon)\b/.test(n)) {
    return ['animation'];
  }
  if (/\b(cine|movie|movies|film|cinema|series|drama|paramount)\b/.test(n)) {
    return ['movies'];
  }
  if (/\b(sport|sports|deporte|deportes|espn|fox sports|tdp|teledeporte|gol)\b/.test(n)) {
    return ['sports'];
  }
  if (/\b(music|música|musica|mtv|vh1|radio|concert|hits|rock|jazz|pop)\b/.test(n)) {
    return ['music'];
  }
  if (/\b(docu|documentary|history|discovery|nat geo|science|ciencia)\b/.test(n)) {
    return ['documentary'];
  }
  if (/\b(edu|educa|universidad|unam|canal once)\b/.test(n)) {
    return ['education'];
  }
  if (/\b(cultur|arte|art)\b/.test(n)) {
    return ['culture'];
  }
  return ['entertainment'];
}

function parseFreeTvPlaylist(
  content: string,
  countryNameMap: Map<string, string>,
): TVChannel[] {
  const lines = content.split(/\r?\n/);
  const byKey = new Map<string, TVChannel>();

  let pendingName: string | null = null;
  let pendingGroup: string | null = null;
  let pendingNsfw = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.toUpperCase().startsWith('#EXTINF')) {
      // Ignoramos estrictamente tvg-logo para mantener cero peticiones de imágenes a terceros
      const groupMatch = line.match(/group-title="([^"]+)"/i);
      pendingGroup = groupMatch ? groupMatch[1].trim() : null;

      const commaIndex = line.lastIndexOf(',');
      if (commaIndex !== -1 && commaIndex < line.length - 1) {
        pendingName = line.slice(commaIndex + 1).trim();
      } else {
        const tvgNameMatch = line.match(/tvg-name="([^"]+)"/i);
        pendingName = tvgNameMatch ? tvgNameMatch[1].trim() : null;
      }

      pendingNsfw =
        /tvg-nsfw="true"/i.test(line) ||
        !isSafeChannel({
          name: pendingName ?? '',
          group: pendingGroup,
        });
      continue;
    }

    if (line.startsWith('#')) continue;

    if (!isValidHttpsUrl(line)) {
      pendingName = null;
      pendingGroup = null;
      pendingNsfw = false;
      continue;
    }

    const cleanName = (pendingName || 'Canal Verificado').replace(/\s+/g, ' ').trim();
    const adultFlag = pendingNsfw || isAdultChannel({ name: cleanName, group: pendingGroup });
    const groupKey = pendingGroup ? pendingGroup.toLowerCase().trim() : '';
    const resolvedCountry =
      countryNameMap.get(groupKey) ??
      COUNTRY_ALIASES[groupKey] ??
      (groupKey.length === 2 ? groupKey.toUpperCase() : 'INT');

    const normName = normalizeChannelName(cleanName);
    const dedupeKey = `${resolvedCountry}:${normName}`;
    const existing = byKey.get(dedupeKey);

    if (existing) {
      if (!existing.streams.some((s) => s.url === line)) {
        existing.streams.push({ url: line });
      }
      if (adultFlag) {
        existing.isAdult = true;
        existing.isVerified = false;
        existing.categories = [ADULT_CATEGORY_LABEL];
      }
    } else {
      byKey.set(dedupeKey, {
        id: `freetv-${resolvedCountry.toLowerCase()}-${byKey.size}-${normName.slice(0, 18).replace(/\s+/g, '-')}`,
        name: cleanName,
        country: resolvedCountry,
        categories: adultFlag ? [ADULT_CATEGORY_LABEL] : inferCategoriesFromName(cleanName),
        streams: [{ url: line }],
        ...(adultFlag ? { isAdult: true } : { isVerified: true }),
        ...(resolvedCountry === 'JP' ? { isJapan: true } : {}),
        ...(resolvedCountry === 'CO' ? { isColombia: true } : {}),
      });
    }

    pendingName = null;
    pendingGroup = null;
    pendingNsfw = false;
  }

  return Array.from(byKey.values());
}

/**
 * Descarga, cruza y unifica el catálogo público de iptv-org con la lista curada Free-TV/IPTV.
 * - Solo canales con al menos 1 stream HTTPS válido.
 * - Excluye estrictamente canales con is_nsfw: true.
 * - No conserva ni solicita URLs de logos externos (descarta tvg-logo).
 * - Deduplicación inteligente: prioriza streams verificados de Free-TV/IPTV con fallback a iptv-org.
 * - Extracción completa de JP y CO (country, subdivision, network y broadcast_area).
 * - Caché local de 5 minutos en localStorage.
 */
export async function fetchIptvCatalog(forceRefresh = false): Promise<CatalogData> {
  if (!forceRefresh) {
    const cached = readCatalogCache();
    if (cached) {
      return cached;
    }
  }

  const [channelsRes, streamsRes, countriesRes, categoriesRes, freeTvText] = await Promise.all([
    fetch(`${API_BASE}/channels.json`, { cache: 'no-cache' }),
    fetch(`${API_BASE}/streams.json`, { cache: 'no-cache' }),
    fetch(`${API_BASE}/countries.json`, { cache: 'no-cache' }),
    fetch(`${API_BASE}/categories.json`, { cache: 'no-cache' }),
    fetch(FREE_TV_PLAYLIST_URL, { cache: 'no-cache' })
      .then((res) => (res.ok ? res.text() : null))
      .catch(() => null),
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

  // Mapa de nombres de países para resolver group-title de Free-TV/IPTV
  const countryNameMap = new Map<string, string>();
  for (const c of rawCountries) {
    const code = c.code.toUpperCase();
    countryNameMap.set(c.name.toLowerCase(), code);
    countryNameMap.set(code.toLowerCase(), code);
  }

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

  // 2. Identificar redes de Japón (JP) y Colombia (CO) y cruzar channels.json
  const jpNetworks = new Set<string>();
  const coNetworks = new Set<string>();
  for (const ch of rawChannels) {
    const code = ch.country?.toUpperCase();
    if (code === 'JP' && ch.network && ch.network.trim()) {
      jpNetworks.add(ch.network.trim().toLowerCase());
    } else if (code === 'CO' && ch.network && ch.network.trim()) {
      coNetworks.add(ch.network.trim().toLowerCase());
    }
  }

  const matchesCountryExtended = (
    ch: RawIptvChannel,
    targetCode: 'JP' | 'CO',
    networks: Set<string>,
  ): boolean => {
    if (ch.country?.toUpperCase() === targetCode) return true;
    if (ch.subdivision?.toUpperCase().startsWith(targetCode)) return true;
    if (ch.network && networks.has(ch.network.trim().toLowerCase())) return true;
    if (
      Array.isArray(ch.broadcast_area) &&
      ch.broadcast_area.some((area) => {
        const u = area.trim().toUpperCase();
        return (
          u === targetCode ||
          u === `C/${targetCode}` ||
          u.startsWith(`S/${targetCode}-`) ||
          u.endsWith(`/${targetCode}`)
        );
      })
    ) {
      return true;
    }
    return false;
  };

  const countryCounts = new Map<string, number>();
  const mergedChannels: TVChannel[] = [];
  const indexByCountryAndName = new Map<string, TVChannel>();
  const indexByName = new Map<string, TVChannel>();

  for (const ch of rawChannels) {
    if (!ch.id || !ch.name) continue;

    const channelStreams = streamsByChannel.get(ch.id);
    if (!channelStreams || channelStreams.length === 0) continue;

    // Ordenar streams: preferir .m3u8 y mayor resolución conocida
    channelStreams.sort((a, b) => {
      const aM3u8 = a.url.toLowerCase().includes('.m3u8') ? 1 : 0;
      const bM3u8 = b.url.toLowerCase().includes('.m3u8') ? 1 : 0;
      if (aM3u8 !== bM3u8) return bM3u8 - aM3u8;
      return qualityScore(b.quality) - qualityScore(a.quality);
    });

    const adultFlag = isAdultChannel(ch);
    const japanFlag = matchesCountryExtended(ch, 'JP', jpNetworks);
    const colombiaFlag = matchesCountryExtended(ch, 'CO', coNetworks);
    const openCorsFeatured = !adultFlag && isCuratedOpenCorsChannel(ch.name);
    const countryCode = (
      ch.country || (japanFlag ? 'JP' : colombiaFlag ? 'CO' : 'INT')
    ).toUpperCase();

    // Los conteos del selector de país reflejan canales de la guía normal
    if (!adultFlag) {
      countryCounts.set(countryCode, (countryCounts.get(countryCode) ?? 0) + 1);
    }

    const tvChannel: TVChannel = {
      id: ch.id,
      name: ch.name.trim(),
      country: countryCode,
      categories: adultFlag
        ? [ADULT_CATEGORY_LABEL]
        : Array.isArray(ch.categories)
          ? ch.categories.map((cat) => cat.toLowerCase())
          : [],
      // Conservar todos los streams HTTPS disponibles para fallback automático y selección
      streams: channelStreams,
      ...(japanFlag ? { isJapan: true } : {}),
      ...(colombiaFlag ? { isColombia: true } : {}),
      ...(openCorsFeatured ? { isVerified: true } : {}),
      ...(adultFlag ? { isAdult: true } : {}),
    };

    mergedChannels.push(tvChannel);

    const norm = normalizeChannelName(tvChannel.name);
    const countryKey = `${countryCode}:${norm}`;
    if (!indexByCountryAndName.has(countryKey)) {
      indexByCountryAndName.set(countryKey, tvChannel);
    }
    if (!indexByName.has(norm)) {
      indexByName.set(norm, tvChannel);
    }
  }

  // 3. Integrar y deduplicar la fuente curada prioritaria Free-TV/IPTV
  if (freeTvText) {
    const curatedChannels = parseFreeTvPlaylist(freeTvText, countryNameMap);

    for (const curated of curatedChannels) {
      const norm = normalizeChannelName(curated.name);
      const exactMatch =
        indexByCountryAndName.get(`${curated.country}:${norm}`) ?? indexByName.get(norm);

      if (exactMatch) {
        if (curated.isAdult || exactMatch.isAdult) {
          exactMatch.isAdult = true;
          exactMatch.isVerified = false;
          exactMatch.categories = [ADULT_CATEGORY_LABEL];
        } else {
          exactMatch.isVerified = true;
        }
        if (curated.isJapan) exactMatch.isJapan = true;
        if (curated.isColombia) exactMatch.isColombia = true;

        // Priorizar los streams verificados de Free-TV al inicio, manteniendo los de iptv-org como fallback
        const existingUrls = new Set(exactMatch.streams.map((s) => s.url));
        const newVerifiedStreams = curated.streams.filter((s) => !existingUrls.has(s.url));
        if (newVerifiedStreams.length > 0) {
          exactMatch.streams = [...newVerifiedStreams, ...exactMatch.streams];
        }
      } else {
        mergedChannels.push(curated);
        if (!curated.isAdult) {
          countryCounts.set(curated.country, (countryCounts.get(curated.country) ?? 0) + 1);
        }
        indexByCountryAndName.set(`${curated.country}:${norm}`, curated);
        if (!indexByName.has(norm)) {
          indexByName.set(norm, curated);
        }
      }
    }
  }

  // Normalizar aislamiento de canales adultos en última capa antes de ordenar y cachear
  const normalizedCatalog = mergedChannels.map((ch) => {
    if (isAdultChannel(ch)) {
      return {
        ...ch,
        isAdult: true,
        isVerified: false,
        categories: [ADULT_CATEGORY_LABEL],
      };
    }
    return ch;
  });

  // Orden prioritario: canales públicos abiertos curados (CORS abierto) > Verificados > alfabético
  normalizedCatalog.sort((a, b) => {
    const aCurated = !a.isAdult && isCuratedOpenCorsChannel(a.name) ? 1 : 0;
    const bCurated = !b.isAdult && isCuratedOpenCorsChannel(b.name) ? 1 : 0;
    if (aCurated !== bCurated) return bCurated - aCurated;
    const aVer = a.isVerified ? 1 : 0;
    const bVer = b.isVerified ? 1 : 0;
    if (aVer !== bVer) return bVer - aVer;
    return a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });
  });

  // 4. Construir lista de países con canales activos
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
    channels: normalizedCatalog,
    countries,
    categories,
    fetchedAt: Date.now(),
    fromCache: false,
  };

  writeCatalogCache(result);
  return result;
}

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
        !isSafeChannel({
          name: pendingName ?? '',
          group: pendingGroup,
        });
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
    // Re-validar HTTPS y barrera anti-NSFW al cargar por seguridad
    return parsed.filter(
      (ch): ch is TVChannel =>
        Boolean(ch && typeof ch.id === 'string' && typeof ch.name === 'string' && Array.isArray(ch.streams)) &&
        ch.streams.some((s: StreamOption) => isValidHttpsUrl(s.url)) &&
        isSafeChannel(ch),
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

export function loadFailedSessionChannels(): string[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.FAILED_SESSION);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFailedSessionChannels(ids: string[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEYS.FAILED_SESSION, JSON.stringify(ids));
  } catch {
    // ignore
  }
}
