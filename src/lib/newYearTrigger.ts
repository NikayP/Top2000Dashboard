import type { LiveApiResponse, LiveTrackItem, Song } from "@/lib/types";
import { parseDutchTimeMs } from "@/hooks/useLiveTop2000";

export const EDITION_YEAR = 2026;
export const NEW_YEAR = 2027;
export const NYE_DISMISSED_STORAGE_KEY = `top2000-nye-dismissed-${NEW_YEAR}`;

// CET (+01:00) timestamps for the 2026 -> 2027 Top 2000 transition
export const FINALE_HOUR_START_MS = Date.parse("2026-12-31T23:00:00+01:00");
export const FINALE_EARLIEST_MS = Date.parse("2026-12-31T23:45:00+01:00");
export const MIDNIGHT_NEW_YEAR_MS = Date.parse("2027-01-01T00:00:00+01:00");
export const NYE_WINDOW_END_MS = Date.parse("2027-01-02T00:00:00+01:00");

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Format an epoch timestamp (ms) into NPO's Dutch local time format (CET +01:00) */
export function formatDutchIsoLocal(epochMs: number): string {
  const d = new Date(epochMs + 3_600_000); // CET = UTC+1 in December/January
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}`;
}

export function isTrackNumberOne(
  track: LiveTrackItem | null,
  numberOneSong: Song | null,
  isDevSimulation = false
): boolean {
  if (!track) return false;

  const startMs = parseDutchTimeMs(track.startTime);
  const inFinaleHour =
    isDevSimulation ||
    (startMs !== null && startMs >= FINALE_HOUR_START_MS && startMs < NYE_WINDOW_END_MS) ||
    track.startTime.startsWith(`${EDITION_YEAR}-12-31T23:`);

  if (track.rank === 1) {
    return isDevSimulation || startMs === null || inFinaleHour;
  }
  if (!numberOneSong) return false;

  const inFinaleTimeframe =
    isDevSimulation ||
    (startMs !== null && startMs >= FINALE_EARLIEST_MS && startMs < NYE_WINDOW_END_MS) ||
    track.startTime.startsWith(`${EDITION_YEAR}-12-31T23:`);

  if (!inFinaleTimeframe) return false;

  const tNorm = normalizeText(track.title);
  const aNorm = normalizeText(track.artist);
  const sTitle = normalizeText(numberOneSong.title);
  const sArtist = normalizeText(numberOneSong.artist);

  return (
    tNorm === sTitle &&
    (aNorm === sArtist || aNorm.includes(sArtist) || sArtist.includes(aNorm))
  );
}

export interface EvaluateNewYearOptions {
  liveData: LiveApiResponse | null;
  liveLoading?: boolean;
  effectiveNowMs: number;
  numberOneSong: Song | null;
  isDevSimulation?: boolean;
}

/**
 * Determines whether the final song (#1) of the 2026 Top 2000 has finished.
 * Respects `effectiveNowMs` so Stream (~28s delay) and FM (0s delay) stay perfectly synced.
 */
export function isTop2000Finished({
  liveData,
  liveLoading = false,
  effectiveNowMs,
  numberOneSong,
  isDevSimulation = false,
}: EvaluateNewYearOptions): boolean {
  const current = liveData?.current ?? null;
  const history = liveData?.history ?? [];

  // 1. If #1 is currently active on air, wait until its endTime has actually passed
  if (isTrackNumberOne(current, numberOneSong, isDevSimulation)) {
    const endMs = current ? parseDutchTimeMs(current.endTime) : null;
    if (endMs !== null) {
      return effectiveNowMs >= endMs;
    }
    return !isDevSimulation && effectiveNowMs >= MIDNIGHT_NEW_YEAR_MS;
  }

  // 2. If #1 has already moved into history (e.g. post-midnight song started)
  const numberOneInHistory = history.some((item) => {
    if (!isTrackNumberOne(item, numberOneSong, isDevSimulation)) return false;
    if (isDevSimulation) return true;
    const startMs = parseDutchTimeMs(item.startTime);
    return (
      (startMs !== null && startMs >= FINALE_HOUR_START_MS) ||
      item.startTime.startsWith(`${EDITION_YEAR}-12-31`)
    );
  });

  if (numberOneInHistory) {
    return true;
  }

  // 3. Midnight clock fallback if the user opens the dashboard on Jan 1 or feed hiccups
  //    Wait for initial live fetch to finish first so we never cut off #1 if it runs past 00:00:00
  if (
    !isDevSimulation &&
    !(liveLoading && !liveData) &&
    effectiveNowMs >= MIDNIGHT_NEW_YEAR_MS &&
    effectiveNowMs < NYE_WINDOW_END_MS
  ) {
    return true;
  }

  return false;
}

const FALLBACK_TOP_SONGS = [
  { rank: 1, artist: "Queen", title: "Bohemian Rhapsody" },
  { rank: 2, artist: "Billy Joel", title: "Piano Man" },
  { rank: 3, artist: "Eagles", title: "Hotel California" },
  { rank: 4, artist: "Coldplay", title: "Fix You" },
  { rank: 5, artist: "Pearl Jam", title: "Black" },
];

function resolveTopFive(songs: Song[], latestYearIdx: number) {
  return FALLBACK_TOP_SONGS.map((fallback) => {
    const found = songs.find((s) => s.ranks[latestYearIdx] === fallback.rank);
    return {
      rank: fallback.rank,
      artist: found?.artist ?? fallback.artist,
      title: found?.title ?? fallback.title,
    };
  });
}

/**
 * Dev helper: simulates the final `secondsRemaining` of #1 (Queen - Bohemian Rhapsody)
 * using the exact same LiveApiResponse shape as /api/live.
 */
export function buildFinaleSimulationData(
  effectiveNowMs: number,
  songs: Song[],
  latestYearIdx: number,
  secondsRemaining = 10
): LiveApiResponse {
  const topFive = resolveTopFive(songs, latestYearIdx);
  const trackDurationMs = 355_000; // 5:55
  const endMs = effectiveNowMs + secondsRemaining * 1000;
  const startMs = endMs - trackDurationMs;

  const current: LiveTrackItem = {
    rank: 1,
    title: topFive[0].title,
    rawTitle: `#1 ${topFive[0].title}`,
    artist: topFive[0].artist,
    startTime: formatDutchIsoLocal(startMs),
    endTime: formatDutchIsoLocal(endMs),
    imageUrl: null,
  };

  const history: LiveTrackItem[] = topFive.slice(1).map((item, idx) => {
    const itemEnd = startMs - 15_000 - idx * 310_000;
    const itemStart = itemEnd - 295_000;
    return {
      rank: item.rank,
      title: item.title,
      rawTitle: `#${item.rank} ${item.title}`,
      artist: item.artist,
      startTime: formatDutchIsoLocal(itemStart),
      endTime: formatDutchIsoLocal(itemEnd),
      imageUrl: null,
    };
  });

  return {
    ok: true,
    fetchedAt: new Date(effectiveNowMs).toISOString(),
    serverNowMs: effectiveNowMs,
    current,
    history,
    broadcast: {
      title: "Top 2000 Finale (Dev Simulatie)",
      presenters: "NPO Radio 2",
      startTime: `${EDITION_YEAR}-12-31T22:00:00`,
      endTime: `${NEW_YEAR}-01-01T00:00:00`,
      imageUrl: null,
    },
    nextBroadcast: null,
    streamUrl: "https://icecast.omroep.nl/radio2-bb-mp3",
  };
}

/**
 * Dev helper: simulates right after midnight when #1 has moved into history
 * and the first post-Top 2000 track of 2027 is playing.
 */
export function buildPostMidnightSimulationData(
  effectiveNowMs: number,
  songs: Song[],
  latestYearIdx: number
): LiveApiResponse {
  const topFive = resolveTopFive(songs, latestYearIdx);
  const currentStartMs = effectiveNowMs - 18_000;
  const currentEndMs = currentStartMs + 264_000;

  const current: LiveTrackItem = {
    rank: null,
    title: "Happy New Year",
    rawTitle: "Happy New Year",
    artist: "ABBA",
    startTime: formatDutchIsoLocal(currentStartMs),
    endTime: formatDutchIsoLocal(currentEndMs),
    imageUrl: null,
  };

  const history: LiveTrackItem[] = topFive.map((item, idx) => {
    const itemEnd = currentStartMs - 10_000 - idx * 320_000;
    const itemStart = itemEnd - 305_000;
    return {
      rank: item.rank,
      title: item.title,
      rawTitle: `#${item.rank} ${item.title}`,
      artist: item.artist,
      startTime: formatDutchIsoLocal(itemStart),
      endTime: formatDutchIsoLocal(itemEnd),
      imageUrl: null,
    };
  });

  return {
    ok: true,
    fetchedAt: new Date(effectiveNowMs).toISOString(),
    serverNowMs: effectiveNowMs,
    current,
    history,
    broadcast: {
      title: `Gelukkig ${NEW_YEAR} op NPO Radio 2 (Dev Simulatie)`,
      presenters: "NPO Radio 2",
      startTime: `${NEW_YEAR}-01-01T00:00:00`,
      endTime: `${NEW_YEAR}-01-01T02:00:00`,
      imageUrl: null,
    },
    nextBroadcast: null,
    streamUrl: "https://icecast.omroep.nl/radio2-bb-mp3",
  };
}
