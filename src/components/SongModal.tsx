"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Calendar,
  Globe,
  Languages,
  Radio,
  TrendingUp,
  X,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Song } from "@/lib/types";
import { getRankYAxisConfig } from "@/lib/rankAxis";
import { ChartTooltip } from "./ui/ChartTooltip";

interface SongModalProps {
  song: Song;
  years: number[];
  countryNames: Record<string, string>;
  backLabel?: string | null;
  onBack?: () => void;
  onClose: () => void;
  onSelectArtist: (artist: string) => void;
  onCompareSong: (song: Song) => void;
  onCorrelateSong: (song: Song) => void;
}

export function SongModal({
  song,
  years,
  countryNames,
  backLabel,
  onBack,
  onClose,
  onSelectArtist,
  onCompareSong,
  onCorrelateSong,
}: SongModalProps) {
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);

  const chartData = useMemo(
    () =>
      years.map((y, idx) => ({
        year: y,
        positie: song.ranks[idx],
      })),
    [years, song.ranks]
  );

  const yAxis = useMemo(() => getRankYAxisConfig(song.ranks), [song.ranks]);

  const current2026 = song.ranks[years.length - 1];
  const hoveredIdx = hoveredYear !== null ? years.indexOf(hoveredYear) : -1;
  const hoveredRank = hoveredIdx >= 0 ? song.ranks[hoveredIdx] : null;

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
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="detail-modal-title"
                className="text-xl font-semibold tracking-tight text-[var(--text)] sm:text-2xl"
              >
                {song.title}
              </h2>
              {current2026 !== null ? (
                <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] tabular-nums">
                  2026: #{current2026}
                </span>
              ) : null}
              {song.isEvergreen ? (
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  Evergreen · {years.length}/{years.length}
                </span>
              ) : null}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-[var(--text-secondary)]">
              <div className="flex flex-wrap items-center gap-1.5">
                {song.artists.map((a, idx) => (
                  <React.Fragment key={a}>
                    {idx > 0 ? <span className="text-[var(--text-muted)]">&amp;</span> : null}
                    <button
                      onClick={() => onSelectArtist(a)}
                      className="font-medium text-[var(--text)] underline decoration-[var(--border-strong)] underline-offset-4 transition hover:text-[var(--accent)] hover:decoration-[var(--accent)]"
                    >
                      {a}
                    </button>
                  </React.Fragment>
                ))}
              </div>

              <span className="hidden text-[var(--text-muted)] sm:inline">·</span>

              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 tabular-nums">
                  <Calendar className="h-3 w-3 text-[var(--text-muted)]" />
                  {song.releaseYear}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5">
                  <Globe className="h-3 w-3 text-[var(--text-muted)]" />
                  {countryNames[song.country] || song.country}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5">
                  <Languages className="h-3 w-3 text-[var(--text-muted)]" />
                  {song.language}
                </span>
                {song.day2026 && song.hour2026 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 tabular-nums">
                    <Radio className="h-3 w-3 text-[var(--accent)]" />
                    {song.day2026.slice(5)} · {song.hour2026}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              onClick={() => onCorrelateSong(song)}
              className="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] sm:inline-flex"
            >
              <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
              Correlaties
            </button>
            <button
              onClick={() => onCompareSong(song)}
              className="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] sm:inline-flex"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Vergelijk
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
            <div className="text-[11px] font-medium text-[var(--text-muted)]">Hoogste</div>
            <div className="mt-0.5 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
              #{song.bestRank}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
              in {song.bestYear}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">Noteringen</div>
            <div className="mt-0.5 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
              {song.appearances}×
            </div>
            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {song.firstYear}–{song.lastYear}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">Gemiddeld</div>
            <div className="mt-0.5 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
              #{song.avgRank}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
              laagste #{song.worstRank}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">Spreiding</div>
            <div className="mt-0.5 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
              ±{song.volatility}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">standaardafw.</div>
          </div>
        </div>

        {/* Wide rank trajectory chart */}
        <div>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Koersverloop{" "}
              <span className="font-normal text-[var(--text-muted)]">(1999–2026)</span>
            </h3>
            <div className="flex items-center gap-1.5">
              {hoveredYear !== null ? (
                <span className="hidden rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)] tabular-nums sm:inline-flex">
                  {hoveredYear}:{" "}
                  <strong className="ml-1 font-semibold text-[var(--text)]">
                    {hoveredRank !== null ? `#${hoveredRank}` : "niet genoteerd"}
                  </strong>
                </span>
              ) : null}
              <button
                onClick={() => onCorrelateSong(song)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)] sm:hidden"
              >
                <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
                Correlaties
              </button>
              <button
                onClick={() => onCompareSong(song)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)] sm:hidden"
              >
                <TrendingUp className="h-3.5 w-3.5" />
                Vergelijk
              </button>
            </div>
          </div>

          <div className="h-52 w-full rounded-2xl border border-[var(--border)] bg-[var(--canvas)]/60 px-3 pt-3 pb-2 sm:h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 2 }}>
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
                  reversed
                  domain={yAxis.domain}
                  ticks={yAxis.ticks}
                  interval={0}
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `#${v}`}
                  width={46}
                />
                <Tooltip
                  content={
                    <ChartTooltip
                      valueFormatter={(v) => [v ? `#${v}` : "Niet genoteerd", "Positie"]}
                    />
                  }
                />
                {hoveredYear !== null ? (
                  <ReferenceLine
                    x={hoveredYear}
                    stroke="var(--border-strong)"
                    strokeDasharray="3 3"
                  />
                ) : null}
                <Line
                  type="monotone"
                  dataKey="positie"
                  stroke="var(--accent)"
                  strokeWidth={2.25}
                  dot={{ r: 2.5, fill: "var(--accent)", strokeWidth: 0 }}
                  activeDot={{
                    r: 5,
                    fill: "var(--accent)",
                    stroke: "var(--surface)",
                    strokeWidth: 2,
                  }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
                {hoveredYear !== null && hoveredRank !== null ? (
                  <ReferenceDot
                    x={hoveredYear}
                    y={hoveredRank}
                    r={5}
                    fill="var(--accent)"
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                ) : null}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* All 28 editions — 14×2 chronological rows on desktop */}
        <div>
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Noteringen per editie
            </h3>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {song.appearances} van {years.length} edities
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7 lg:grid-cols-[repeat(14,minmax(0,1fr))]">
            {years.map((y, idx) => {
              const r = song.ranks[idx];
              const isBest = r !== null && r === song.bestRank;
              const isHovered = hoveredYear === y;
              return (
                <div
                  key={y}
                  onMouseEnter={() => setHoveredYear(y)}
                  onMouseLeave={() => setHoveredYear(null)}
                  title={r !== null ? `${y}: #${r}` : `${y}: Niet genoteerd`}
                  className={`cursor-default rounded-xl border px-1 py-1.5 text-center tabular-nums transition ${
                    isBest
                      ? isHovered
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                        : "border-[var(--accent)]/45 bg-[var(--accent-soft)]"
                      : r !== null
                        ? isHovered
                          ? "border-[var(--border-strong)] bg-[var(--surface-hover)]"
                          : "border-[var(--border)] bg-[var(--surface-subtle)]/55"
                        : isHovered
                          ? "border-[var(--border)] bg-[var(--surface-subtle)]/40 opacity-70"
                          : "border-transparent bg-[var(--surface-subtle)]/25 opacity-40"
                  }`}
                >
                  <div className="text-[10px] leading-tight text-[var(--text-muted)]">{y}</div>
                  <div
                    className={`mt-0.5 text-[11px] font-semibold leading-tight ${
                      isBest ? "text-[var(--accent)]" : "text-[var(--text)]"
                    }`}
                  >
                    {r !== null ? `#${r}` : "—"}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
