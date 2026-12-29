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
  image_url_400x400?: string;
  image_url_200x200?: string;
}

interface RawNpoBroadcast {
  title?: string;
  presenters?: string;
  startdatetime?: string;
  stopdatetime?: string;
  image_url_400x400?: string;
  image_url_200x200?: string;
}

function parseNpoTrack(raw: RawNpoTrack): LiveTrackItem {
  const rawTitle = (raw.title || "").trim();
  const match = rawTitle.match(/^#(\d+)\s*[:\-–]\s*(.+)$/);
  const rank = match ? Number(match[1]) : null;
  const title = match ? match[2].trim() : rawTitle;

  return {
    rank: rank && rank >= 1 && rank <= 2000 ? rank : null,
    title,
    rawTitle,
    artist: (raw.artist || "").trim(),
    startTime: raw.startdatetime || "",
    endTime: raw.enddatetime || "",
    imageUrl: raw.image_url_400x400 || raw.image_url_200x200 || null,
  };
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
    imageUrl: raw.image_url_400x400 || raw.image_url_200x200 || null,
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

export async function GET(request: Request) {
  const url = new URL(request.url);
  const isFresh = url.searchParams.get("fresh") === "1";

  try {
    const headers = {
      "User-Agent": "Top2000Dashboard/1.0",
      Accept: "application/json",
      "Cache-Control": "no-cache",
    };

    const [tracksRes, broadcastsRes] = await Promise.all([
      fetch(TRACKS_URL, { headers, cache: "no-store" }),
      fetch(BROADCASTS_URL, { headers, cache: "no-store" }),
    ]);

    if (!tracksRes.ok) {
      throw new Error(`NPO tracks feed returned ${tracksRes.status}`);
    }

    const tracksJson = (await tracksRes.json()) as { data?: RawNpoTrack[] };
    const broadcastsJson = broadcastsRes.ok
      ? ((await broadcastsRes.json()) as { data?: RawNpoBroadcast[] })
      : { data: [] };

    const parsedTracks = (tracksJson.data || []).map(parseNpoTrack);
    const current = parsedTracks[0] || null;
    const history = parsedTracks.slice(1, 35);
    const { current: broadcast, next: nextBroadcast } = pickBroadcasts(
      broadcastsJson.data || []
    );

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
        // Fresh transition checks bypass CDN completely; regular polls cache max 3s
        "Cache-Control": isFresh
          ? "no-store, no-cache, must-revalidate"
          : "public, s-maxage=3, stale-while-revalidate=2",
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
