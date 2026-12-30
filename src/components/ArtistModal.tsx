"use client";

import React, { useMemo } from "react";
import { Activity, ArrowLeft, Globe, Music2, X } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Song } from "@/lib/types";
import { getArtistTimeline } from "@/lib/analytics";
import { Sparkline } from "./ui/Sparkline";
import { ChartTooltip } from "./ui/ChartTooltip";

interface ArtistModalProps {
  artistName: string;
  songs: Song[];
  years: number[];
  countryNames: Record<string, string>;
  includeCollabs: boolean;
  backLabel?: string | null;
  onBack?: () => void;
  onClose: () => void;
  onSelectSong: (song: Song) => void;
  onCorrelateArtist: (artist: string) => void;
}

export function ArtistModal({
  artistName,
  songs,
  years,
  countryNames,
  includeCollabs,
  backLabel,
  onBack,
  onClose,
  onSelectSong,
  onCorrelateArtist,
}: ArtistModalProps) {
  const artistSongs = useMemo(
    () =>
      songs
        .filter((s) =>
          includeCollabs ? s.artists.includes(artistName) : s.artist === artistName
        )
        .sort((a, b) => a.bestRank - b.bestRank),
    [artistName, songs, includeCollabs]
  );

  const timeline = useMemo(
    () =>
      getArtistTimeline(songs, years, [artistName], includeCollabs, "count").map(
        (pt) => ({
          year: pt.year,
          aantal: pt[artistName] || 0,
        })
      ),
    [artistName, songs, years, includeCollabs]
  );

  const totalNoteringen = artistSongs.reduce((acc, s) => acc + s.appearances, 0);
  const count2026 = artistSongs.filter((s) => s.ranks[years.length - 1] !== null).length;
  const bestSong = artistSongs[0];
  const countryCode =
    artistSongs.find((s) => s.country !== "UNKNOWN")?.country || "UNKNOWN";
  const peakEntry = timeline.reduce(
    (best, cur) => (cur.aantal > best.aantal ? cur : best),
    { year: years[0], aantal: 0 }
  );

  return (
    <div className="animate-detail-swap flex min-h-0 flex-auto flex-col">
      {/* Header */}
      <div className="shrink-0 border-b border-[var(--border)] px-5 py-4 sm:px-7 sm:py-5">
        {backLabel && onBack ? (
          <button
            onClick={onBack}
            className="mb-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Terug naar {backLabel}</span>
          </button>
        ) : null}

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2
              id="detail-modal-title"
              className="truncate text-xl font-semibold tracking-tight text-[var(--text)] sm:text-2xl"
            >
              {artistName}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5">
                <Globe className="h-3 w-3 text-[var(--text-muted)]" />
                {countryNames[countryCode] || countryCode}
              </span>
              <span className="inline-flex items-center rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5">
                {includeCollabs ? "Incl. samenwerkingen" : "Alleen exacte credit"}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => onCorrelateArtist(artistName)}
              className="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] sm:inline-flex"
            >
              <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
              Correlaties
            </button>
            <div className="hidden h-5 w-px bg-[var(--border)] sm:block" />
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
              aria-label="Sluiten"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-auto space-y-5 overflow-y-auto px-5 py-4 sm:px-7 sm:py-5">
        {/* Stats strip */}
        <div className="grid grid-cols-2 divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">In 2026</div>
            <div className="mt-0.5 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
              {count2026}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">nummers</div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">Piekjaar</div>
            <div className="mt-0.5 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
              {peakEntry.aantal}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
              in {peakEntry.year}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">
              Unieke tracks
            </div>
            <div className="mt-0.5 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
              {artistSongs.length}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {totalNoteringen} noteringen
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">Hoogste</div>
            <div className="mt-0.5 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
              {bestSong ? `#${bestSong.bestRank}` : "—"}
            </div>
            <div className="truncate text-[11px] text-[var(--text-muted)]">
              {bestSong?.title}
            </div>
          </div>
        </div>

        {/* Count per year chart */}
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Aantal noteringen per jaar{" "}
              <span className="font-normal text-[var(--text-muted)]">(1999–2026)</span>
            </h3>
            <button
              onClick={() => onCorrelateArtist(artistName)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)] sm:hidden"
            >
              <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
              Correlaties
            </button>
          </div>
          <div className="h-44 w-full rounded-2xl border border-[var(--border)] bg-[var(--canvas)]/60 px-3 pt-3 pb-2 sm:h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeline} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="artistAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="year"
                  type="number"
                  domain={[1999, 2026]}
                  ticks={[2000, 2005, 2010, 2015, 2020, 2025]}
                  padding={{ left: 10, right: 10 }}
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  content={
                    <ChartTooltip
                      valueFormatter={(v) => [`${v ?? 0} nummers`, "Aantal"]}
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="aantal"
                  stroke="var(--accent)"
                  fill="url(#artistAreaFill)"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Song list — 2-column grid on desktop */}
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
              <Music2 className="h-4 w-4 text-[var(--text-muted)]" />
              Alle nummers ({artistSongs.length})
            </h3>
            <span className="text-xs text-[var(--text-muted)]">Gesorteerd op piekpositie</span>
          </div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {artistSongs.map((s) => {
              const r2026 = s.ranks[years.length - 1];
              return (
                <button
                  key={s.id}
                  onClick={() => onSelectSong(s)}
                  className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/35 px-3.5 py-2.5 text-left transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[var(--text)] transition group-hover:text-[var(--accent)]">
                      {s.title}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] tabular-nums">
                      {s.releaseYear} · {s.appearances}× · piek #{s.bestRank} ({s.bestYear})
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <Sparkline ranks={s.ranks} width={60} height={18} />
                    <div className="w-12 text-right text-xs font-semibold tabular-nums">
                      {r2026 !== null ? (
                        <span className="text-[var(--text)]">#{r2026}</span>
                      ) : (
                        <span className="text-[var(--text-muted)]">uit</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
