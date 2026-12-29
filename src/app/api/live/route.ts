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

function pickCurrentBroadcast(list: RawNpoBroadcast[]): LiveBroadcastInfo | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  const nowNl = getAmsterdamIsoLocal();

  const active = list.find(
    (b) =>
      b.startdatetime &&
      b.stopdatetime &&
      b.startdatetime <= nowNl &&
      nowNl <= b.stopdatetime
  );
  const chosen = active || list[0];
  if (!chosen) return null;

  return {
    title: (chosen.title || "NPO Radio 2 Top 2000").trim(),
    presenters: (chosen.presenters || "").trim(),
    startTime: chosen.startdatetime || "",
    endTime: chosen.stopdatetime || "",
    imageUrl: chosen.image_url_400x400 || chosen.image_url_200x200 || null,
  };
}

export async function GET() {
  try {
    const headers = {
      "User-Agent": "Top2000Dashboard/1.0",
      Accept: "application/json",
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
    const broadcast = pickCurrentBroadcast(broadcastsJson.data || []);

    const payload: LiveApiResponse = {
      ok: true,
      fetchedAt: new Date().toISOString(),
      current,
      history,
      broadcast,
      streamUrl: STREAM_URL,
    };

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30",
      },
    });
  } catch (err) {
    const payload: LiveApiResponse = {
      ok: false,
      fetchedAt: new Date().toISOString(),
      current: null,
      history: [],
      broadcast: null,
      streamUrl: STREAM_URL,
      error: err instanceof Error ? err.message : "Onbekende fout",
    };
    return NextResponse.json(payload, { status: 200 });
  }
}
