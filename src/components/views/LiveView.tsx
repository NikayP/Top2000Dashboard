"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Clock,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  LiveApiResponse,
  LiveSyncMode,
  LiveTrackItem,
  Song,
  YearEntry,
} from "@/lib/types";
import { getYearEntries } from "@/lib/analytics";
import { getRankYAxisConfig } from "@/lib/rankAxis";
import {
  formatClockHHMM,
  getTrackStableKey,
  parseDutchTimeMs,
  type BetweenTracksReason,
} from "@/hooks/useLiveTop2000";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Sparkline } from "@/components/ui/Sparkline";
import { ChartTooltip } from "@/components/ui/ChartTooltip";

interface LiveViewProps {
  songs: Song[];
  years: number[];
  countryNames: Record<string, string>;
  liveData: LiveApiResponse | null;
  liveLoading: boolean;
  syncMode: LiveSyncMode;
  onSetSyncMode: (mode: LiveSyncMode) => void;
  streamOffsetSec: number;
  effectiveNowMs: number;
  progressPct: number;
  elapsedSec: number;
  totalSec: number;
  remainingSec: number;
  isBetweenTracks: boolean;
  betweenReason: BetweenTracksReason;
  justChanged: boolean;
  onRefresh: () => void;
  audioState: "idle" | "loading" | "playing" | "error";
  isMuted: boolean;
  volume: number;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSetVolume: (v: number) => void;
  onSelectSong: (song: Song) => void;
  onSelectArtist: (artist: string) => void;
  isTop2000Finished?: boolean;
  onReplayNewYear?: () => void;
}

const SHORT_TERM_COUNT = 8;
const MIN_TRACK_STEP_MS = 175_000; // 2m55s minimum average spacing
const MAX_TRACK_STEP_MS = 460_000; // 7m40s maximum average spacing
const HOUR_START_OFFSET_MS = 4.5 * 60_000; // NPO starts music around HH:04:30 after NOS Journaal

function normalizeForMatch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(en|and)\b/g, "&")
    .replace(/[^a-z0-9&]+/g, " ")
    .trim();
}

function formatHourRange(hour: string): string {
  return hour.replace(" uur", "").replace("-0:00", "-00:00");
}

function parseHourBlockStartMs(day: string | null, hour: string | null): number | null {
  if (!day || !hour) return null;
  const m = hour.match(/^(\d{1,2}):00/);
  if (!m) return null;
  const hh = String(Number(m[1])).padStart(2, "0");
  const ms = Date.parse(`${day}T${hh}:00:00+01:00`);
  return Number.isNaN(ms) ? null : ms;
}

function formatEpochDutchHHMM(epochMs: number): string {
  // Round to nearest minute in CET (+01:00) to avoid jerky 5-minute truncation jumps
  const d = new Date(epochMs + 3_600_000 + 30_000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatDayLabel(day: string): string {
  const m = day.match(/\d{4}-(\d{2})-(\d{2})/);
  if (!m) return day;
  const d = Number(m[2]);
  const weekdayMap: Record<number, string> = {
    25: "Vr 25 dec",
    26: "Za 26 dec",
    27: "Zo 27 dec",
    28: "Ma 28 dec",
    29: "Di 29 dec",
    30: "Wo 30 dec",
    31: "Do 31 dec",
  };
  return weekdayMap[d] || `${d} dec`;
}

function formatDayShort(day: string | null): string {
  if (!day) return "";
  const m = day.match(/\d{4}-(\d{2})-(\d{2})/);
  if (!m) return day;
  return `${Number(m[2])} dec`;
}

export function LiveView({
  songs,
  years,
  countryNames,
  liveData,
  liveLoading,
  syncMode,
  onSetSyncMode,
  streamOffsetSec,
  effectiveNowMs,
  progressPct,
  elapsedSec,
  totalSec,
  remainingSec,
  isBetweenTracks,
  betweenReason,
  justChanged,
  onRefresh,
  audioState,
  isMuted,
  volume,
  onTogglePlay,
  onToggleMute,
  onSetVolume,
  onSelectSong,
  onSelectArtist,
  isTop2000Finished = false,
  onReplayNewYear,
}: LiveViewProps) {
  const yearIndex2026 = years.length - 1;
  const [lookupQuery, setLookupQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedHour, setSelectedHour] = useState<string>("all");

  // Index 2026 entries by rank and hour block for instant O(1) lookup & accurate hour-anchored ETAs
  const { entries2026, byRank, hourBlocks } = useMemo(() => {
    const list = getYearEntries(songs, yearIndex2026);
    const map = new Map<number, YearEntry>();
    const blocks = new Map<string, number[]>();
    for (const e of list) {
      map.set(e.rank, e);
      if (e.song.day2026 && e.song.hour2026) {
        const key = `${e.song.day2026}|${e.song.hour2026}`;
        if (!blocks.has(key)) blocks.set(key, []);
        blocks.get(key)!.push(e.rank);
      }
    }
    for (const ranks of blocks.values()) {
      ranks.sort((a, b) => b - a); // countdown order inside each hour
    }
    return { entries2026: list, byRank: map, hourBlocks: blocks };
  }, [songs, yearIndex2026]);

  const matchEntry = (
    track: LiveTrackItem | null,
    anchorRank: number | null = null
  ): YearEntry | null => {
    if (!track) return null;
    if (track.rank && byRank.has(track.rank)) {
      return byRank.get(track.rank)!;
    }
    const tNorm = normalizeForMatch(track.title);
    const aNorm = normalizeForMatch(track.artist);
    if (!tNorm) return null;

    const exactTitleMatches = entries2026.filter((e) => {
      const et = normalizeForMatch(e.song.title);
      const ea = normalizeForMatch(e.song.artist);
      return (
        et === tNorm &&
        (ea === aNorm || ea.includes(aNorm) || aNorm.includes(ea))
      );
    });

    if (exactTitleMatches.length === 1) {
      return exactTitleMatches[0];
    }

    if (exactTitleMatches.length > 1) {
      // Disambiguate duplicate titles (e.g. "One", "Somebody To Love") by exact artist or proximity to countdown
      const exactArtist = exactTitleMatches.filter(
        (e) => normalizeForMatch(e.song.artist) === aNorm
      );
      const pool = exactArtist.length > 0 ? exactArtist : exactTitleMatches;
      if (anchorRank !== null) {
        return [...pool].sort(
          (a, b) => Math.abs(a.rank - anchorRank) - Math.abs(b.rank - anchorRank)
        )[0];
      }
      return pool[0];
    }

    // Fallback for minor spacing/spelling variations (e.g. "My Hometown" vs "My Home Town")
    // only within a narrow window right next to the current countdown anchor
    if (anchorRank !== null) {
      const tCompact = tNorm.replace(/\s+/g, "");
      for (let r = anchorRank; r >= Math.max(1, anchorRank - 3); r--) {
        const e = byRank.get(r);
        if (!e) continue;
        const et = normalizeForMatch(e.song.title);
        const etCompact = et.replace(/\s+/g, "");
        const ea = normalizeForMatch(e.song.artist);
        const artistMatches = ea === aNorm || ea.includes(aNorm) || aNorm.includes(ea);
        const titleClose =
          et.includes(tNorm) ||
          tNorm.includes(et) ||
          etCompact === tCompact ||
          etCompact.includes(tCompact) ||
          tCompact.includes(etCompact);
        if (artistMatches && titleClose) return e;
      }
    }

    return null;
  };

  const currentTrack = liveData?.current || null;
  // Find latest ranked track in history (checking both explicit #rank and title/artist match)
  const lastRankedHistoryRank = useMemo(() => {
    for (const item of liveData?.history || []) {
      if (item.rank !== null) return item.rank;
      const matched = matchEntry(item);
      if (matched) return matched.rank;
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveData?.history, entries2026, byRank]);

  const currentEntry = matchEntry(currentTrack, lastRankedHistoryRank);
  // Rank of the actual track playing right now (null during non-Top-2000 items/jingles)
  const currentTrackRank = currentTrack?.rank ?? currentEntry?.rank ?? null;
  // Countdown anchor rank (falls back to latest ranked history track during jingles/non-list tracks)
  const currentRank = currentTrackRank ?? lastRankedHistoryRank;

  // Short-term upcoming: next 8 songs counting down toward #1
  const shortTermUpcoming = useMemo(() => {
    if (!currentRank) return [];
    const list: YearEntry[] = [];
    for (let r = currentRank - 1; r >= Math.max(1, currentRank - SHORT_TERM_COUNT); r--) {
      const e = byRank.get(r);
      if (e) list.push(e);
    }
    return list;
  }, [currentRank, byRank]);

  // Bucket clock to 30s so ETAs never show times in the past without churning every second
  const nowBucketMs = Math.floor(effectiveNowMs / 30_000) * 30_000;

  // Hour-anchored ETA calculation:
  // - Remaining songs in the current hour distribute smoothly from current track's endTime to HH:58
  // - Future hour blocks anchor cleanly to HH:04:30 (after NOS Journaal) and scale by that hour's song count (7..16)
  const upcomingEtaByRank = useMemo(() => {
    const map = new Map<number, string>();
    const baseEndMs = currentTrack ? parseDutchTimeMs(currentTrack.endTime) : null;
    if (!baseEndMs || !currentRank || shortTermUpcoming.length === 0) return map;

    const curBlockEntry = currentEntry || byRank.get(currentRank) || null;
    const curHourKey =
      curBlockEntry?.song.day2026 && curBlockEntry?.song.hour2026
        ? `${curBlockEntry.song.day2026}|${curBlockEntry.song.hour2026}`
        : null;

    const anchorMs = Math.max(baseEndMs + 10_000, nowBucketMs);
    let prevEtaMs = 0;

    for (let i = 0; i < shortTermUpcoming.length; i++) {
      const item = shortTermUpcoming[i];
      const itemDay = item.song.day2026;
      const itemHour = item.song.hour2026;
      const itemKey = itemDay && itemHour ? `${itemDay}|${itemHour}` : null;
      const blockRanks = itemKey ? hourBlocks.get(itemKey) : undefined;
      const hStart = parseHourBlockStartMs(itemDay, itemHour);

      let etaMs: number;
      if (itemKey && blockRanks && hStart !== null) {
        const isFinalDec31Hour = itemDay === "2026-12-31" && Boolean(itemHour?.startsWith("23:"));
        const hEnd = hStart + (isFinalDec31Hour ? 60 : 58) * 60_000;

        if (itemKey === curHourKey) {
          const remainingInHour = blockRanks.filter((r) => r < currentRank);
          const idxInRemaining = Math.max(0, remainingInHour.indexOf(item.rank));
          const stepMs = Math.max(
            MIN_TRACK_STEP_MS,
            Math.min(MAX_TRACK_STEP_MS, (hEnd - anchorMs) / Math.max(1, remainingInHour.length))
          );
          etaMs = anchorMs + idxInRemaining * stepMs;
        } else {
          const scheduledStart = hStart + HOUR_START_OFFSET_MS;
          const blockStart = Math.max(scheduledStart, anchorMs);
          const idxInBlock = Math.max(0, blockRanks.indexOf(item.rank));
          const stepMs = (hEnd - scheduledStart) / Math.max(1, blockRanks.length);
          etaMs = blockStart + idxInBlock * stepMs;
        }
      } else {
        etaMs = prevEtaMs ? prevEtaMs + 250_000 : anchorMs;
      }

      if (prevEtaMs > 0 && etaMs < prevEtaMs + 120_000) {
        etaMs = prevEtaMs + 120_000;
      }
      prevEtaMs = etaMs;
      map.set(item.rank, formatEpochDutchHHMM(etaMs));
    }

    return map;
  }, [currentTrack, currentEntry, currentRank, shortTermUpcoming, byRank, hourBlocks, nowBucketMs]);

  const nextEntry = shortTermUpcoming[0] || null;

  // Short-term history: last 8 played songs (exact same count for symmetry)
  const shortTermHistory = useMemo(
    () => (liveData?.history || []).slice(0, SHORT_TERM_COUNT),
    [liveData?.history]
  );

  // Full remaining schedule grouped by Day -> Hour
  const upcomingSchedule = useMemo(() => {
    const maxRank = currentRank ? currentRank - 1 : 2000;
    const dayMap = new Map<string, Map<string, YearEntry[]>>();

    for (let r = maxRank; r >= 1; r--) {
      const e = byRank.get(r);
      if (!e || !e.song.day2026 || !e.song.hour2026) continue;
      if (!dayMap.has(e.song.day2026)) dayMap.set(e.song.day2026, new Map());
      const hourMap = dayMap.get(e.song.day2026)!;
      if (!hourMap.has(e.song.hour2026)) hourMap.set(e.song.hour2026, []);
      hourMap.get(e.song.hour2026)!.push(e);
    }

    return Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, hourMap]) => {
        const hours = Array.from(hourMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([hour, items]) => ({
            hour,
            items: items.sort((a, b) => b.rank - a.rank),
          }));
        const count = hours.reduce((acc, h) => acc + h.items.length, 0);
        const firstRank = hours[0]?.items[0]?.rank ?? 0;
        const lastHour = hours[hours.length - 1];
        const lastRank = lastHour?.items[lastHour.items.length - 1]?.rank ?? 0;
        return { day, hours, count, firstRank, lastRank };
      });
  }, [currentRank, byRank]);

  const activeDayObj = useMemo(() => {
    if (upcomingSchedule.length === 0) return null;
    if (selectedDay) {
      const found = upcomingSchedule.find((d) => d.day === selectedDay);
      if (found) return found;
    }
    return upcomingSchedule[0];
  }, [upcomingSchedule, selectedDay]);

  const lookupResults = useMemo(() => {
    const q = lookupQuery.trim().toLowerCase();
    if (!q) return [];
    const qRank = Number(q.replace(/^#/, ""));
    return entries2026
      .filter((e) => {
        if (!Number.isNaN(qRank) && qRank >= 1 && qRank <= 2000 && e.rank === qRank) {
          return true;
        }
        return (
          e.song.title.toLowerCase().includes(q) ||
          e.song.artist.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [lookupQuery, entries2026]);

  const currentChartData = useMemo(() => {
    if (!currentEntry) return [];
    return years.map((y, idx) => ({
      year: y,
      positie: currentEntry.song.ranks[idx],
    }));
  }, [currentEntry, years]);

  const currentYAxis = useMemo(
    () => getRankYAxisConfig(currentEntry ? currentEntry.song.ranks : []),
    [currentEntry]
  );

  const playedCount = currentRank ? 2000 - currentRank + 1 : 0;
  const listProgressPct = currentRank ? ((playedCount / 2000) * 100).toFixed(1) : "0.0";
  const remainingCount = currentRank ? currentRank - 1 : 0;

  const handleManualRefresh = () => {
    setRefreshing(true);
    onRefresh();
    setTimeout(() => setRefreshing(false), 600);
  };

  const trackKey = getTrackStableKey(currentTrack) || "empty";

  return (
    <div className="space-y-8">
      {/* Top Bar: Live status, DJ & Audio stream */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium">
            <span className="inline-flex items-center gap-2 text-[var(--accent)]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent)] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent)]" />
              </span>
              Nu live op NPO Radio 2
            </span>
            {liveData?.broadcast?.presenters && (
              <span className="text-[var(--text-secondary)] tabular-nums">
                · {liveData.broadcast.presenters}
                {liveData.broadcast.startTime && liveData.broadcast.endTime
                  ? ` (${formatClockHHMM(liveData.broadcast.startTime)}–${formatClockHHMM(
                      liveData.broadcast.endTime
                    )})`
                  : ""}
              </span>
            )}
            {liveData?.nextBroadcast?.presenters && (
              <span className="hidden text-[var(--text-muted)] tabular-nums md:inline">
                · straks {formatClockHHMM(liveData.nextBroadcast.startTime)}{" "}
                {liveData.nextBroadcast.presenters}
              </span>
            )}
          </div>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[var(--text)]">
            Top 2000 Live 2026
          </h1>
        </div>

        {/* Audio stream + Sync mode + Refresh controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Stream vs FM clock sync toggle */}
          <div
            className="inline-flex h-9 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs"
            role="group"
            aria-label="Klok-synchronisatie"
          >
            <button
              onClick={() => onSetSyncMode("stream")}
              title={`Synchroniseer met webstream (~${streamOffsetSec}s vertraging)`}
              className={`h-full rounded-full px-3 font-medium transition ${
                syncMode === "stream"
                  ? "bg-[var(--text)] text-[var(--canvas)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              Stream
            </button>
            <button
              onClick={() => onSetSyncMode("fm")}
              title="Directe FM- en studioklok (0s vertraging)"
              className={`h-full rounded-full px-3 font-medium transition ${
                syncMode === "fm"
                  ? "bg-[var(--text)] text-[var(--canvas)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              FM
            </button>
          </div>

          <button
            onClick={onTogglePlay}
            className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-xs font-medium transition ${
              audioState === "playing"
                ? "bg-[var(--accent)] text-white shadow-xs"
                : "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-subtle)]"
            }`}
          >
            {audioState === "playing" ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" />
                Live radio pauzeren
              </>
            ) : audioState === "loading" ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Verbinden…
              </>
            ) : audioState === "error" ? (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                Opnieuw proberen
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                Luister live mee
              </>
            )}
          </button>

          {audioState === "playing" && (
            <div className="flex h-9 items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3">
              <button
                onClick={onToggleMute}
                className="text-[var(--text-secondary)] transition hover:text-[var(--text)]"
                aria-label={isMuted ? "Geluid aan" : "Geluid dempen"}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => onSetVolume(Number(e.target.value))}
                aria-label="Volume"
                className="h-1 w-16 cursor-pointer accent-[var(--accent)]"
              />
            </div>
          )}

          <button
            onClick={handleManualRefresh}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
            aria-label="Ververs live feed"
            title="Nu verversen"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Slim Countdown Progress OR Post-Finale New Year Banner */}
      {isTop2000Finished ? (
        <div className="surface-card flex flex-col items-start justify-between gap-3 rounded-2xl px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div
              aria-hidden="true"
              className="flex h-7 w-1.5 flex-col overflow-hidden rounded-full border border-[var(--border)]"
            >
              <span className="flex-1 bg-[#e51d36]" />
              <span className="flex-1 bg-[#22c55e]" />
              <span className="flex-1 bg-zinc-950" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--text)]">
                Gelukkig 2027! De Top 2000 van 2026 is afgelopen.
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Alle 2.000 nummers zijn gedraaid — bekijk het vuurwerk gerust nog een keer.
              </p>
            </div>
          </div>
          {onReplayNewYear && (
            <button
              type="button"
              onClick={onReplayNewYear}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-[var(--text)] px-4 text-xs font-medium text-[var(--canvas)] transition hover:opacity-90"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#22c55e]" />
              Nieuwjaarsscherm opnieuw tonen
            </button>
          )}
        </div>
      ) : (
        currentRank && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--text-secondary)] tabular-nums">
                Positie <strong className="font-semibold text-[var(--text)]">#{currentRank}</strong> van 2.000
              </span>
              <span className="text-[var(--text-muted)] tabular-nums">
                {listProgressPct}% gedraaid · nog{" "}
                <strong className="font-medium text-[var(--text-secondary)]">
                  {remainingCount.toLocaleString("nl-NL")}
                </strong>{" "}
                nummers tot #1
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-700"
                style={{ width: `${listProgressPct}%` }}
              />
            </div>
          </div>
        )
      )}

      {/* Hero Now Playing Card */}
      {liveLoading && !currentTrack ? (
        <div className="surface-card flex h-56 items-center justify-center rounded-2xl">
          <div className="flex items-center gap-2.5 text-xs text-[var(--text-muted)]">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
            Live uitzending ophalen…
          </div>
        </div>
      ) : currentTrack ? (
        <section
          className={`surface-card overflow-hidden rounded-2xl p-6 transition-shadow duration-700 ${
            justChanged ? "ring-1 ring-[var(--accent)]/50" : ""
          }`}
        >
          <div
            key={trackKey}
            className="animate-track-enter grid grid-cols-1 gap-6 lg:grid-cols-12"
          >
            {/* Left: Artwork + Track Info + Progress */}
            <div className="flex flex-col justify-between gap-5 lg:col-span-7">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] sm:h-32 sm:w-32">
                  {currentTrack.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={currentTrack.imageUrl}
                      alt={`${currentTrack.artist} - ${currentTrack.title}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                      <Radio className="h-8 w-8" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {currentTrackRank && (
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent)] tabular-nums">
                        #{currentTrackRank}
                      </span>
                    )}
                    {currentEntry && (
                      <StatusBadge
                        status={currentEntry.status}
                        delta={currentEntry.delta}
                        yearsAbsent={currentEntry.yearsAbsent}
                      />
                    )}
                    {currentEntry?.prevRank && (
                      <span className="text-xs text-[var(--text-muted)] tabular-nums">
                        2025: #{currentEntry.prevRank}
                      </span>
                    )}
                    {justChanged && (
                      <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        Nu gestart
                      </span>
                    )}
                  </div>

                  <h2 className="mt-2 truncate text-2xl font-semibold tracking-tight text-[var(--text)] sm:text-3xl">
                    {currentEntry ? currentEntry.song.title : currentTrack.title}
                  </h2>

                  <button
                    onClick={() =>
                      onSelectArtist(
                        currentEntry ? currentEntry.song.artist : currentTrack.artist
                      )
                    }
                    className="mt-0.5 truncate text-base font-medium text-[var(--text-secondary)] transition hover:text-[var(--text)] hover:underline"
                  >
                    {currentEntry ? currentEntry.song.artist : currentTrack.artist}
                  </button>

                  {currentEntry && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
                      <span>{currentEntry.song.releaseYear}</span>
                      <span>·</span>
                      <span>
                        {countryNames[currentEntry.song.country] || currentEntry.song.country}
                      </span>
                      <span>·</span>
                      <span>{currentEntry.song.appearances}× in Top 2000</span>
                      <span>·</span>
                      <span>Piek #{currentEntry.song.bestRank}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Live track progress OR smooth between-tracks studio transition */}
              {totalSec > 0 && (
                <div>
                  {isBetweenTracks ? (
                    <>
                      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div className="animate-live-sweep absolute inset-y-0 w-1/3 rounded-full bg-[var(--accent)]" />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                          {isTop2000Finished
                            ? "Top 2000 2026 is afgelopen — Gelukkig 2027!"
                            : betweenReason === "news"
                              ? "NOS Journaal & uurwissel — ververst automatisch…"
                              : "Tussen twee nummers (studio / DJ) — ververst automatisch…"}
                        </span>
                        {nextEntry && (
                          <span className="truncate text-[var(--text-muted)] tabular-nums">
                            Straks: #{nextEntry.rank} {nextEntry.song.title}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div
                          className="h-full rounded-full bg-[var(--text)] transition-all duration-1000 ease-linear"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                        <span>
                          {formatClockHHMM(currentTrack.startTime)} · {formatDuration(elapsedSec)}
                        </span>
                        <span>
                          nog {formatDuration(remainingSec)} · {formatClockHHMM(currentTrack.endTime)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right: Mini 28-year trajectory chart */}
            {currentEntry && (
              <div className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--canvas)]/60 p-4 lg:col-span-5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Koersverloop 1999–2026
                  </span>
                  <button
                    onClick={() => onSelectSong(currentEntry.song)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text)] transition hover:text-[var(--accent)]"
                  >
                    Alle stats
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={currentChartData}
                      margin={{ top: 10, right: 10, left: 4, bottom: 2 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="var(--border)"
                      />
                      <XAxis
                        dataKey="year"
                        type="number"
                        domain={[1999, 2026]}
                        ticks={[2000, 2005, 2010, 2015, 2020, 2025]}
                        padding={{ left: 6, right: 6 }}
                        tick={{ fontSize: 10, fill: "var(--text-muted)" }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        reversed
                        domain={currentYAxis.domain}
                        ticks={currentYAxis.ticks}
                        interval={0}
                        tickFormatter={(v) => `#${v}`}
                        tick={{ fontSize: 10, fill: "var(--text-muted)" }}
                        tickLine={false}
                        axisLine={false}
                        width={42}
                      />
                      <Tooltip
                        content={
                          <ChartTooltip
                            valueFormatter={(v) => [v ? `#${v}` : "Uit lijst", "Positie"]}
                          />
                        }
                      />
                      <Line
                        type="monotone"
                        dataKey="positie"
                        stroke="var(--accent)"
                        strokeWidth={2}
                        dot={(props) => {
                          const { cx, cy, index, value } = props;
                          if (
                            value == null ||
                            typeof cx !== "number" ||
                            typeof cy !== "number" ||
                            typeof index !== "number"
                          ) {
                            return <g key={`empty-${index}`} />;
                          }
                          const prev = index > 0 ? currentChartData[index - 1]?.positie : null;
                          const next =
                            index < currentChartData.length - 1
                              ? currentChartData[index + 1]?.positie
                              : null;
                          const isLatest = index === currentChartData.length - 1;
                          const isIsolated = prev === null && next === null;
                          if (!isLatest && !isIsolated) {
                            return <g key={`none-${index}`} />;
                          }
                          return (
                            <circle
                              key={`dot-${index}`}
                              cx={cx}
                              cy={cy}
                              r={isLatest ? 3.5 : 2.5}
                              fill="var(--accent)"
                              stroke="var(--surface)"
                              strokeWidth={1.5}
                            />
                          );
                        }}
                        activeDot={{ r: 4, fill: "var(--accent)" }}
                        connectNulls={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : (
        <div className="surface-card rounded-2xl p-6 text-center text-sm text-[var(--text-secondary)]">
          De live feed van NPO Radio 2 is op dit moment even niet bereikbaar. Klik rechtsboven op verversen of bekijk hieronder het uitzendschema van 2026.
        </div>
      )}

      {/* Short-Term: Next 8 vs. Last 8 (balanced height, zero empty space) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {/* Next up (short term) */}
        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
                Hierna op de radio
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                De eerstvolgende {shortTermUpcoming.length} nummers
              </p>
            </div>
            {shortTermUpcoming[0]?.song.hour2026 && (
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                {formatHourRange(shortTermUpcoming[0].song.hour2026)}
              </span>
            )}
          </div>

          {shortTermUpcoming.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              Geen komende nummers beschikbaar.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {shortTermUpcoming.map((e, idx) => (
                <div
                  key={e.song.id}
                  onClick={() => onSelectSong(e.song)}
                  className="group -mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition hover:bg-[var(--surface-subtle)]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`w-11 shrink-0 text-sm font-semibold tabular-nums ${
                        idx === 0 ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                      }`}
                    >
                      #{e.rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-[var(--text)]">
                          {e.song.title}
                        </span>
                        {idx === 0 && (
                          <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                            Volgende
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-[var(--text-secondary)] tabular-nums">
                        <button
                          onClick={(ev) => {
                            ev.stopPropagation();
                            onSelectArtist(e.song.artist);
                          }}
                          className="hover:text-[var(--text)] hover:underline"
                        >
                          {e.song.artist}
                        </button>
                        {upcomingEtaByRank.has(e.rank)
                          ? ` · ~${upcomingEtaByRank.get(e.rank)}`
                          : e.song.hour2026
                            ? ` · ${e.song.hour2026.replace(" uur", "")}`
                            : ""}
                      </div>
                    </div>
                  </div>
                  <div className="hidden sm:block">
                    <Sparkline ranks={e.song.ranks} width={64} height={20} scale="log" />
                  </div>
                  <div className="flex w-16 shrink-0 justify-end">
                    <StatusBadge
                      status={e.status}
                      delta={e.delta}
                      yearsAbsent={e.yearsAbsent}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recently played (exact same count: 8) */}
        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
                Net gedraaid
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Laatste {shortTermHistory.length} nummers live van NPO Radio 2
              </p>
            </div>
            {shortTermHistory[0] && (
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                laatste om {formatClockHHMM(shortTermHistory[0].startTime)}
              </span>
            )}
          </div>

          {shortTermHistory.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              Nog geen recente nummers geladen.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {shortTermHistory.map((item, idx) => {
                const entry = matchEntry(item, currentRank);
                const clock = formatClockHHMM(item.startTime);
                return (
                  <div
                    key={`${item.startTime}-${idx}`}
                    onClick={() => entry && onSelectSong(entry.song)}
                    className={`group -mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition ${
                      entry ? "cursor-pointer hover:bg-[var(--surface-subtle)]" : ""
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="w-10 shrink-0 text-xs text-[var(--text-muted)] tabular-nums">
                        {clock || "—"}
                      </span>
                      <span className="w-11 shrink-0 text-sm font-semibold text-[var(--text)] tabular-nums">
                        {item.rank ? `#${item.rank}` : "—"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-[var(--text)]">
                          {entry ? entry.song.title : item.title}
                        </div>
                        <div className="truncate text-xs text-[var(--text-secondary)]">
                          {entry ? entry.song.artist : item.artist}
                        </div>
                      </div>
                    </div>
                    {entry && (
                      <>
                        <div className="hidden sm:block">
                          <Sparkline ranks={entry.song.ranks} width={64} height={20} scale="log" />
                        </div>
                        <div className="flex w-16 shrink-0 justify-end">
                          <StatusBadge
                            status={entry.status}
                            delta={entry.delta}
                            yearsAbsent={entry.yearsAbsent}
                          />
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Full Upcoming Schedule (symmetrical full-width) + Instant Lookup */}
      <section className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[var(--text)]">
              Wat er nog gaat komen
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              {currentRank
                ? `Volledig uitzendschema van #${currentRank - 1} tot en met #1 op oudjaarsavond`
                : "Volledig uitzendschema van de Top 2000 2026"}
            </p>
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Wanneer komt… (titel, artiest of #positie)"
              className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-4 text-xs text-[var(--text)] placeholder-[var(--text-muted)] outline-none transition focus:border-[var(--border-strong)]"
            />
          </div>
        </div>

        {lookupResults.length > 0 && (
          <div className="surface-card rounded-2xl p-4">
            <div className="mb-2 px-2 text-xs font-medium text-[var(--text-muted)]">
              Zoekresultaten in 2026 ({lookupResults.length})
            </div>
            <div className="divide-y divide-[var(--border)]">
              {lookupResults.map((e) => {
                const isNow = currentRank !== null && e.rank === currentRank;
                const isPast = currentRank !== null && e.rank > currentRank;
                const songsAway =
                  currentRank !== null && e.rank < currentRank ? currentRank - e.rank : null;
                return (
                  <div
                    key={e.song.id}
                    onClick={() => onSelectSong(e.song)}
                    className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition hover:bg-[var(--surface-subtle)]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-12 shrink-0 text-sm font-semibold text-[var(--text)] tabular-nums">
                        #{e.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[var(--text)]">
                          {e.song.title}
                        </div>
                        <div className="truncate text-xs text-[var(--text-secondary)]">
                          {e.song.artist}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs tabular-nums">
                      {isNow ? (
                        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-medium text-[var(--accent)]">
                          Nu op de radio
                        </span>
                      ) : isPast ? (
                        <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[var(--text-muted)]">
                          Al gedraaid · {formatDayShort(e.song.day2026)}{" "}
                          {e.song.hour2026?.replace(" uur", "")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-400">
                          <Clock className="h-3 w-3" />
                          {songsAway !== null ? `Over ${songsAway} nummers · ` : ""}
                          {formatDayShort(e.song.day2026)}{" "}
                          {e.song.hour2026?.replace(" uur", "")}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Day selector pills */}
        {upcomingSchedule.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {upcomingSchedule.map((d, idx) => {
              const active = activeDayObj?.day === d.day;
              return (
                <button
                  key={d.day}
                  onClick={() => {
                    setSelectedDay(d.day);
                    setSelectedHour("all");
                  }}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium tabular-nums transition ${
                    active
                      ? "bg-[var(--text)] text-[var(--canvas)]"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text)]"
                  }`}
                >
                  <span>
                    {formatDayLabel(d.day)}
                    {idx === 0 ? " (vandaag)" : ""}
                  </span>
                  <span className={active ? "opacity-75" : "text-[var(--text-muted)]"}>
                    #{d.firstRank}–#{d.lastRank}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Symmetrical full-width schedule card with hour quick-filter */}
        {activeDayObj && (
          <div className="surface-card overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border)] px-5 py-3.5">
              <button
                onClick={() => setSelectedHour("all")}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  selectedHour === "all"
                    ? "bg-[var(--text)] text-[var(--canvas)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                }`}
              >
                Alle uren ({activeDayObj.hours.length})
              </button>
              {activeDayObj.hours.map((h) => {
                const shortH = h.hour.slice(0, 5);
                const active = selectedHour === h.hour;
                return (
                  <button
                    key={h.hour}
                    onClick={() => setSelectedHour(h.hour)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium tabular-nums transition ${
                      active
                        ? "bg-[var(--text)] text-[var(--canvas)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                    }`}
                  >
                    {shortH}
                  </button>
                );
              })}
            </div>

            <div className="divide-y divide-[var(--border)]">
              {activeDayObj.hours
                .filter((h) => selectedHour === "all" || h.hour === selectedHour)
                .map((h) => {
                  const firstR = h.items[0]?.rank;
                  const lastR = h.items[h.items.length - 1]?.rank;
                  return (
                    <div key={h.hour}>
                      <div className="flex items-center justify-between bg-[var(--surface-subtle)]/70 px-5 py-2.5 text-xs">
                        <span className="font-semibold text-[var(--text)] tabular-nums">
                          {h.hour.replace(" uur", "")}
                        </span>
                        <span className="text-[var(--text-muted)] tabular-nums">
                          #{firstR} → #{lastR} · {h.items.length} nummers
                        </span>
                      </div>

                      <div className="divide-y divide-[var(--border)]">
                        {h.items.map((e) => (
                          <div
                            key={e.song.id}
                            onClick={() => onSelectSong(e.song)}
                            className="group grid cursor-pointer grid-cols-[3.5rem_1fr_auto] items-center gap-3 px-5 py-2.5 transition hover:bg-[var(--surface-subtle)] sm:grid-cols-[4rem_1.4fr_1fr_4rem_5.5rem_4.5rem]"
                          >
                            <span className="text-sm font-semibold text-[var(--text-muted)] tabular-nums">
                              #{e.rank}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-[var(--text)]">
                                {e.song.title}
                              </div>
                              <div className="truncate text-xs text-[var(--text-secondary)] sm:hidden">
                                {e.song.artist} · {e.song.releaseYear}
                              </div>
                            </div>
                            <button
                              onClick={(ev) => {
                                ev.stopPropagation();
                                onSelectArtist(e.song.artist);
                              }}
                              className="hidden truncate text-left text-xs text-[var(--text-secondary)] transition hover:text-[var(--text)] hover:underline sm:block"
                            >
                              {e.song.artist}
                            </button>
                            <span className="hidden text-right text-xs text-[var(--text-muted)] tabular-nums sm:block">
                              {e.song.releaseYear}
                            </span>
                            <div className="hidden justify-end sm:flex">
                              <Sparkline ranks={e.song.ranks} width={68} height={20} scale="log" />
                            </div>
                            <div className="flex justify-end">
                              <StatusBadge
                                status={e.status}
                                delta={e.delta}
                                yearsAbsent={e.yearsAbsent}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
