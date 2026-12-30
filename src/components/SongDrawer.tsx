"use client";

import React, { useEffect } from "react";
import { Activity, Calendar, Globe, Languages, Radio, TrendingUp, X } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Song } from "@/lib/types";
import { getRankYAxisConfig } from "@/lib/rankAxis";
import { ChartTooltip } from "./ui/ChartTooltip";

interface SongDrawerProps {
  song: Song | null;
  years: number[];
  countryNames: Record<string, string>;
  onClose: () => void;
  onSelectArtist: (artist: string) => void;
  onCompareSong: (song: Song) => void;
  onCorrelateSong: (song: Song) => void;
}

export function SongDrawer({
  song,
  years,
  countryNames,
  onClose,
  onSelectArtist,
  onCompareSong,
  onCorrelateSong,
}: SongDrawerProps) {
  useEffect(() => {
    if (!song) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [song, onClose]);

  if (!song) return null;

  const chartData = years.map((y, idx) => ({
    year: y,
    positie: song.ranks[idx],
  }));

  const yAxis = getRankYAxisConfig(song.ranks);

  const current2026 = song.ranks[years.length - 1];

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
            <div className="flex items-center gap-2">
              {song.isEvergreen && (
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  Evergreen · 28/28
                </span>
              )}
              {current2026 !== null && (
                <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent)] tabular-nums">
                  2026: #{current2026}
                </span>
              )}
            </div>
            <h2 className="mt-2 truncate text-xl font-semibold tracking-tight text-[var(--text)]">
              {song.title}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-[var(--text-secondary)]">
              {song.artists.map((a, idx) => (
                <React.Fragment key={a}>
                  {idx > 0 && <span className="text-[var(--text-muted)]">&amp;</span>}
                  <button
                    onClick={() => onSelectArtist(a)}
                    className="font-medium underline-offset-4 transition hover:text-[var(--text)] hover:underline"
                  >
                    {a}
                  </button>
                </React.Fragment>
              ))}
            </div>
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
          {/* Metadata pills */}
          <div className="flex flex-wrap gap-2 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 py-1 tabular-nums">
              <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {song.releaseYear}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 py-1">
              <Globe className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {countryNames[song.country] || song.country}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 py-1">
              <Languages className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {song.language}
            </span>
            {song.day2026 && song.hour2026 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3 py-1 tabular-nums">
                <Radio className="h-3.5 w-3.5 text-[var(--accent)]" />
                {song.day2026.slice(5)} · {song.hour2026}
              </span>
            )}
          </div>

          {/* Stats strip */}
          <div className="grid grid-cols-2 divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">Hoogste</div>
              <div className="mt-1 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
                #{song.bestRank}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] tabular-nums">in {song.bestYear}</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">Noteringen</div>
              <div className="mt-1 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
                {song.appearances}×
              </div>
              <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {song.firstYear}–{song.lastYear}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">Gemiddeld</div>
              <div className="mt-1 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
                #{song.avgRank}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] tabular-nums">laagste #{song.worstRank}</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">Spreiding</div>
              <div className="mt-1 text-lg font-semibold tracking-tight text-[var(--text)] tabular-nums">
                ±{song.volatility}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">standaardafw.</div>
            </div>
          </div>

          {/* Rank trajectory chart */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Koersverloop (1999–2026)
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => onCorrelateSong(song)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
                >
                  <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Correlaties
                </button>
                <button
                  onClick={() => onCompareSong(song)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  Vergelijk
                </button>
              </div>
            </div>
            <div className="h-56 w-full rounded-2xl border border-[var(--border)] bg-[var(--canvas)]/60 p-3">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 12, left: 4, bottom: 2 }}>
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
                  <Line
                    type="monotone"
                    dataKey="positie"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    dot={{ r: 2.5, fill: "var(--accent)", strokeWidth: 0 }}
                    activeDot={{ r: 4.5, fill: "var(--accent)" }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Year-by-year grid */}
          <div>
            <h3 className="mb-2.5 text-sm font-semibold text-[var(--text)]">
              Noteringen per editie
            </h3>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
              {years.map((y, idx) => {
                const r = song.ranks[idx];
                const isBest = r !== null && r === song.bestRank;
                return (
                  <div
                    key={y}
                    className={`rounded-xl border px-2 py-2 text-center tabular-nums ${
                      isBest
                        ? "border-[var(--accent)]/40 bg-[var(--accent-soft)]"
                        : r !== null
                          ? "border-[var(--border)] bg-[var(--surface-subtle)]/60"
                          : "border-transparent bg-[var(--surface-subtle)]/25 opacity-45"
                    }`}
                  >
                    <div className="text-[10px] text-[var(--text-muted)]">{y}</div>
                    <div
                      className={`mt-0.5 text-xs font-semibold ${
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
    </div>
  );
}
