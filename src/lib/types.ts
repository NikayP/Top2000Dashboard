export interface RawSong {
  id: number;
  a: string; // canonical artist credit
  as: string[]; // individual artists
  t: string; // title
  y: number; // release year
  c: string; // ISO-2 country code
  l: string; // language
  d: string | null; // Dag_2026
  h: string | null; // Uur_2026
  r: (number | null)[]; // ranks aligned with meta.years (1999..2026)
}

export interface RawDataset {
  meta: {
    years: number[];
    totalSongs: number;
    countryNames: Record<string, string>;
    generatedAt: string;
  };
  songs: RawSong[];
}

export interface Song {
  id: number;
  artist: string;
  artists: string[];
  title: string;
  releaseYear: number;
  decade: number;
  country: string;
  language: string;
  day2026: string | null;
  hour2026: string | null;
  ranks: (number | null)[];
  // Precomputed all-time metrics
  appearances: number;
  bestRank: number;
  bestYear: number;
  worstRank: number;
  firstYear: number;
  lastYear: number;
  avgRank: number;
  volatility: number; // standard deviation of ranks
  totalPoints: number; // sum of (2001 - rank)
  isEvergreen: boolean; // in all 28 editions
}

export type EntryStatus = "new" | "reentry" | "up" | "down" | "same";

export interface YearEntry {
  song: Song;
  rank: number;
  prevRank: number | null;
  delta: number | null; // positive = climbed, negative = dropped
  status: EntryStatus;
  yearsAbsent: number;
}

export interface LeaverEntry {
  song: Song;
  prevRank: number;
  returnedLater: boolean;
}

export interface ArtistRow {
  name: string;
  country: string;
  count: number;
  prevCount: number;
  countDelta: number;
  points: number;
  avgRank: number;
  bestRank: number;
  bestSongTitle: string;
  songs: { song: Song; rank: number; delta: number | null; status: EntryStatus }[];
}

export type TabId = "live" | "overzicht" | "editie" | "artiesten" | "trends" | "correlaties" | "dna";

export interface LiveTrackItem {
  rank: number | null;
  title: string;
  rawTitle: string;
  artist: string;
  startTime: string;
  endTime: string;
  imageUrl: string | null;
  spotifyUrl?: string | null;
}

export type LiveSyncMode = "stream" | "fm";

export interface LiveBroadcastInfo {
  title: string;
  presenters: string;
  startTime: string;
  endTime: string;
  imageUrl: string | null;
}

export interface LiveApiResponse {
  ok: boolean;
  fetchedAt: string;
  serverNowMs: number;
  current: LiveTrackItem | null;
  history: LiveTrackItem[];
  broadcast: LiveBroadcastInfo | null;
  nextBroadcast: LiveBroadcastInfo | null;
  streamUrl: string;
  error?: string;
}
