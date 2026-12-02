export interface RawIptvChannel {
  id: string;
  name: string;
  country: string;
  subdivision?: string | null;
  network?: string | null;
  broadcast_area?: string[];
  categories?: string[];
  is_nsfw?: boolean;
}

export interface RawIptvStream {
  channel: string | null;
  url: string;
  quality?: string | null;
  status?: string | null;
}

export interface RawIptvCountry {
  name: string;
  code: string;
  flag?: string;
}

export interface RawIptvCategory {
  id: string;
  name: string;
}

export interface StreamOption {
  url: string;
  quality?: string | null;
}

export interface TVChannel {
  id: string;
  name: string;
  country: string;
  categories: string[];
  streams: StreamOption[];
  isCustom?: boolean;
  isJapan?: boolean;
  isColombia?: boolean;
  isVerified?: boolean;
  isAdult?: boolean;
}

export interface QuickCountryCounts {
  CO: number;
  JP: number;
  LATAM: number;
  ES: number;
  US: number;
  ALL: number;
}

export interface CountryInfo {
  code: string;
  name: string;
  flag: string;
  channelCount: number;
}

export interface CategoryInfo {
  id: string;
  name: string;
}

export interface CatalogData {
  channels: TVChannel[];
  countries: CountryInfo[];
  categories: CategoryInfo[];
  fetchedAt: number;
  fromCache: boolean;
}

export type GuideTab = 'guide' | 'favorites' | 'custom';

export type CountryFilter = 'CO' | 'JP' | 'LATAM' | 'ES' | 'US' | 'ALL' | string;

export type SleepTimerMinutes = 0 | 15 | 30 | 60;

export interface QualityLevel {
  index: number;
  height: number;
  width: number;
  bitrate: number;
  label: string;
}

export interface M3UParseResult {
  channels: TVChannel[];
  skippedNonHttps: number;
  skippedNsfw?: number;
}
