import { NextResponse } from "next/server";
import type {
  LiveApiResponse,
  LiveBroadcastInfo,
  LiveTrackItem,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const TRACKS_URL = "https://www.nporadio2.nl/api/tracks";
const BROADCASTS_URL = "https://www.nporadio2.nl/api/broadcasts";
const STREAM_URL = "https://icecast.omroep.nl/radio2-bb-mp3";

interface RawNpoTrack {
  artist?: string;
  title?: string;
  startdatetime?: string;
  enddatetime?: string;
  image_url_400x400?: string | null;
  image_url_200x200?: string | null;
  spotify_url?: string | null;
}

interface RawNpoBroadcast {
  title?: string;
  presenters?: string;
  startdatetime?: string;
  stopdatetime?: string;
  image_url_400x400?: string | null;
  image_url_200x200?: string | null;
}

// Lightweight in-memory caches on the server instance
let cachedBroadcasts: { data: RawNpoBroadcast[]; fetchedAt: number } | null = null;
const BROADCASTS_TTL_MS = 60_000;

const oembedThumbCache = new Map<string, string | null>();

function normalizeKeyPart(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function cleanImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  // Spotify CDN ignores NPO's appended ?aspect_ratio= params, keep clean URL
  if (url.startsWith("https://i.scdn.co/")) {
    return url.split("?")[0];
  }
  return url;
}

function parseNpoTrack(raw: RawNpoTrack): LiveTrackItem {
  const rawTitle = (raw.title || "").trim();
  const match = rawTitle.match(/^#(\d{1,4})\s*[:\-–—.]?\s*(.+)$/);
  const rank = match ? Number(match[1]) : null;
  const title = match ? match[2].trim() : rawTitle;

  return {
    rank: rank && rank >= 1 && rank <= 2000 ? rank : null,
    title,
    rawTitle,
    artist: (raw.artist || "").trim(),
    startTime: raw.startdatetime || "",
    endTime: raw.enddatetime || "",
    imageUrl: cleanImageUrl(raw.image_url_400x400 || raw.image_url_200x200),
    spotifyUrl: raw.spotify_url || null,
  };
}

function parseDutchTimeMs(ts: string): number {
  if (!ts) return 0;
  const normalized = ts.includes("+") || ts.endsWith("Z") ? ts : `${ts}+01:00`;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Sort newest-first by startTime (stable on ties) and deduplicate consecutive/duplicate
 * NPO playout pushes (e.g. same track pushed twice 1s apart).
 * Keeps the first (newest) entry while preserving any non-null imageUrl/spotifyUrl.
 */
function deduplicateTracks(tracks: LiveTrackItem[]): LiveTrackItem[] {
  const ordered = [...tracks].sort(
    (a, b) => parseDutchTimeMs(b.startTime) - parseDutchTimeMs(a.startTime)
  );
  const result: LiveTrackItem[] = [];
  const seenKeys = new Map<string, number>();

  for (const t of ordered) {
    const key = t.rank
      ? `rank:${t.rank}`
      : `txt:${normalizeKeyPart(t.artist)}|${normalizeKeyPart(t.title)}`;

    const existingIdx = seenKeys.get(key);
    if (existingIdx !== undefined) {
      const existing = result[existingIdx];
      if (!existing.imageUrl && t.imageUrl) existing.imageUrl = t.imageUrl;
      if (!existing.spotifyUrl && t.spotifyUrl) existing.spotifyUrl = t.spotifyUrl;
      continue;
    }

    seenKeys.set(key, result.length);
    result.push({ ...t });
  }

  return result;
}

/** Fallback cover art via Spotify public oEmbed when NPO returns null image_url */
async function resolveSpotifyCover(spotifyUrl: string): Promise<string | null> {
  if (oembedThumbCache.has(spotifyUrl)) {
    return oembedThumbCache.get(spotifyUrl) ?? null;
  }
  try {
    const res = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl)}`,
      { signal: AbortSignal.timeout(1500) }
    );
    if (!res.ok) {
      oembedThumbCache.set(spotifyUrl, null);
      return null;
    }
    const json = (await res.json()) as { thumbnail_url?: string };
    const thumb = json.thumbnail_url || null;
    oembedThumbCache.set(spotifyUrl, thumb);
    return thumb;
  } catch {
    return null;
  }
}

/** Format current wall-clock time in Europe/Amsterdam as YYYY-MM-DDTHH:mm:ss */
function getAmsterdamIsoLocal(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`;
}

function toBroadcastInfo(raw: RawNpoBroadcast): LiveBroadcastInfo {
  return {
    title: (raw.title || "NPO Radio 2 Top 2000").trim(),
    presenters: (raw.presenters || "").trim(),
    startTime: raw.startdatetime || "",
    endTime: raw.stopdatetime || "",
    imageUrl: cleanImageUrl(raw.image_url_400x400 || raw.image_url_200x200),
  };
}

function pickBroadcasts(list: RawNpoBroadcast[]): {
  current: LiveBroadcastInfo | null;
  next: LiveBroadcastInfo | null;
} {
  if (!Array.isArray(list) || list.length === 0) {
    return { current: null, next: null };
  }
  const nowNl = getAmsterdamIsoLocal();

  const sorted = [...list]
    .filter((b) => b.startdatetime && b.stopdatetime)
    .sort((a, b) => (a.startdatetime || "").localeCompare(b.startdatetime || ""));

  const activeIdx = sorted.findIndex(
    (b) => (b.startdatetime || "") <= nowNl && nowNl < (b.stopdatetime || "")
  );

  if (activeIdx >= 0) {
    return {
      current: toBroadcastInfo(sorted[activeIdx]),
      next: sorted[activeIdx + 1] ? toBroadcastInfo(sorted[activeIdx + 1]) : null,
    };
  }

  const upcomingIdx = sorted.findIndex((b) => (b.startdatetime || "") > nowNl);
  return {
    current: list[0] ? toBroadcastInfo(list[0]) : null,
    next: upcomingIdx >= 0 ? toBroadcastInfo(sorted[upcomingIdx]) : null,
  };
}

async function fetchBroadcastsCached(headers: Record<string, string>): Promise<RawNpoBroadcast[]> {
  const now = Date.now();
  if (cachedBroadcasts && now - cachedBroadcasts.fetchedAt < BROADCASTS_TTL_MS) {
    return cachedBroadcasts.data;
  }
  try {
    const res = await fetch(BROADCASTS_URL, { headers, cache: "no-store" });
    if (res.ok) {
      const json = (await res.json()) as { data?: RawNpoBroadcast[] };
      const data = json.data || [];
      cachedBroadcasts = { data, fetchedAt: now };
      return data;
    }
  } catch {
    // Fall back to stale cache if available
  }
  return cachedBroadcasts?.data || [];
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const isFresh = url.searchParams.get("fresh") === "1";

  try {
    const headers = {
      "User-Agent": "Top2000Dashboard/1.0",
      Accept: "application/json",
      "Cache-Control": "no-cache",
    };

    // Cache-bust NPO's edge CDN (which caches bare /api/tracks for s-maxage=15 across nodes
    // and otherwise flip-flops backwards between old/new tracks for ~15s after every song change)
    const tracksUrl = `${TRACKS_URL}?t=${Date.now()}`;

    const [tracksRes, rawBroadcasts] = await Promise.all([
      fetch(tracksUrl, { headers, cache: "no-store" }),
      fetchBroadcastsCached(headers),
    ]);

    if (!tracksRes.ok) {
      throw new Error(`NPO tracks feed returned ${tracksRes.status}`);
    }

    const tracksJson = (await tracksRes.json()) as { data?: RawNpoTrack[] };
    const parsedTracks = deduplicateTracks((tracksJson.data || []).map(parseNpoTrack));
    const current = parsedTracks[0] || null;
    const history = parsedTracks.slice(1, 35);

    // Enrich missing cover art for the top 2 tracks (track[1] may still be active in Stream mode)
    await Promise.all(
      parsedTracks.slice(0, 2).map(async (track) => {
        if (!track.imageUrl && track.spotifyUrl) {
          track.imageUrl = await resolveSpotifyCover(track.spotifyUrl);
        }
      })
    );

    const { current: broadcast, next: nextBroadcast } = pickBroadcasts(rawBroadcasts);

    const serverNowMs = Date.now();
    const payload: LiveApiResponse = {
      ok: true,
      fetchedAt: new Date(serverNowMs).toISOString(),
      serverNowMs,
      current,
      history,
      broadcast,
      nextBroadcast,
      streamUrl: STREAM_URL,
    };

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": isFresh
          ? "no-store, no-cache, must-revalidate"
          : "public, s-maxage=2",
      },
    });
  } catch (err) {
    const serverNowMs = Date.now();
    const payload: LiveApiResponse = {
      ok: false,
      fetchedAt: new Date(serverNowMs).toISOString(),
      serverNowMs,
      current: null,
      history: [],
      broadcast: null,
      nextBroadcast: null,
      streamUrl: STREAM_URL,
      error: err instanceof Error ? err.message : "Onbekende fout",
    };
    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
