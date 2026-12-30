"use client";

import React, { useEffect, useMemo } from "react";
import { Activity, Globe, Music2, X } from "lucide-react";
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

interface ArtistDrawerProps {
  artistName: string | null;
  songs: Song[];
  years: number[];
  countryNames: Record<string, string>;
  includeCollabs: boolean;
  onClose: () => void;
  onSelectSong: (song: Song) => void;
  onCorrelateArtist: (artist: string) => void;
}

export function ArtistDrawer({
  artistName,
  songs,
  years,
  countryNames,
  includeCollabs,
  onClose,
  onSelectSong,
  onCorrelateArtist,
}: ArtistDrawerProps) {
  useEffect(() => {
    if (!artistName) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [artistName, onClose]);

  const artistSongs = useMemo(() => {
    if (!artistName) return [];
    return songs
      .filter((s) =>
        includeCollabs ? s.artists.includes(artistName) : s.artist === artistName
      )
      .sort((a, b) => a.bestRank - b.bestRank);
  }, [artistName, songs, includeCollabs]);

  const timeline = useMemo(() => {
    if (!artistName) return [];
    return getArtistTimeline(songs, years, [artistName], includeCollabs, "count").map(
      (pt) => ({
        year: pt.year,
        aantal: pt[artistName] || 0,
      })
    );
  }, [artistName, songs, years, includeCollabs]);

  if (!artistName) return null;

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
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col border-l border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-6 py-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <Globe className="h-3.5 w-3.5" />
                {countryNames[countryCode] || countryCode}
              </span>
              <span>·</span>
              <span>{includeCollabs ? "Incl. samenwerkingen" : "Alleen exacte credit"}</span>
            </div>
            <h2 className="mt-1.5 truncate text-xl font-semibold tracking-tight text-[var(--text)]">
              {artistName}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            aria-label="Sluiten"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Stats strip */}
          <div className="grid grid-cols-2 divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">In 2026</div>
              <div className="mt-1 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
                {count2026}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">nummers</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">Piekjaar</div>
              <div className="mt-1 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
                {peakEntry.aantal}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] tabular-nums">in {peakEntry.year}</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">Unieke tracks</div>
              <div className="mt-1 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
                {artistSongs.length}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {totalNoteringen} noteringen
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">Hoogste</div>
              <div className="mt-1 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
                {bestSong ? `#${bestSong.bestRank}` : "—"}
              </div>
              <div className="truncate text-[11px] text-[var(--text-muted)]">
                {bestSong?.title}
              </div>
            </div>
          </div>

          {/* Count per year chart */}
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Aantal noteringen per jaar (1999–2026)
              </h3>
              <button
                onClick={() => onCorrelateArtist(artistName)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
              >
                <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
                Correlaties
              </button>
            </div>
            <div className="h-48 w-full rounded-2xl border border-[var(--border)] bg-[var(--canvas)]/60 p-3">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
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
                    padding={{ left: 8, right: 8 }}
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
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Song list */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
                <Music2 className="h-4 w-4 text-[var(--text-muted)]" />
                Alle nummers ({artistSongs.length})
              </h3>
              <span className="text-xs text-[var(--text-muted)]">Gesorteerd op piekpositie</span>
            </div>
            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)]">
              {artistSongs.map((s) => {
                const r2026 = s.ranks[years.length - 1];
                return (
                  <button
                    key={s.id}
                    onClick={() => onSelectSong(s)}
                    className="group flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-[var(--surface-subtle)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-[var(--text)]">
                        {s.title}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] tabular-nums">
                        {s.releaseYear} · {s.appearances}× · piek #{s.bestRank} ({s.bestYear})
                      </div>
                    </div>
                    <Sparkline ranks={s.ranks} width={68} height={20} />
                    <div className="w-14 shrink-0 text-right text-xs font-semibold tabular-nums">
                      {r2026 !== null ? (
                        <span className="text-[var(--text)]">#{r2026}</span>
                      ) : (
                        <span className="text-[var(--text-muted)]">uit</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
