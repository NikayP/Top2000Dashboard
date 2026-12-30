"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Plus, Search, X } from "lucide-react";
import type { Song } from "@/lib/types";
import { getYearEntries } from "@/lib/analytics";
import { getRankYAxisConfig } from "@/lib/rankAxis";
import { Sparkline } from "@/components/ui/Sparkline";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ChartTooltip } from "@/components/ui/ChartTooltip";

const LINE_COLORS = ["#E54865", "#3B82F6", "#10B981", "#F59E0B", "#8B5CF6"];

interface TrendsViewProps {
  songs: Song[];
  years: number[];
  selectedYearIndex: number;
  comparedSongs: Song[];
  onToggleCompare: (song: Song) => void;
  onSelectSong: (song: Song) => void;
  onSelectArtist: (artist: string) => void;
}

export function TrendsView({
  songs,
  years,
  selectedYearIndex,
  comparedSongs,
  onToggleCompare,
  onSelectSong,
  onSelectArtist,
}: TrendsViewProps) {
  const year = years[selectedYearIndex];
  const [searchQuery, setSearchQuery] = useState("");

  const entries = useMemo(
    () => getYearEntries(songs, selectedYearIndex),
    [songs, selectedYearIndex]
  );

  const biggestClimbers = useMemo(
    () =>
      entries
        .filter((e) => e.delta !== null && e.delta > 0)
        .sort((a, b) => (b.delta ?? 0) - (a.delta ?? 0))
        .slice(0, 12),
    [entries]
  );

  const biggestFallers = useMemo(
    () =>
      entries
        .filter((e) => e.delta !== null && e.delta < 0)
        .sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0))
        .slice(0, 12),
    [entries]
  );

  const mostVolatile = useMemo(
    () =>
      songs
        .filter((s) => s.appearances >= 10)
        .sort((a, b) => b.volatility - a.volatility)
        .slice(0, 10),
    [songs]
  );

  const mostStableEvergreens = useMemo(
    () =>
      songs
        .filter((s) => s.isEvergreen)
        .sort((a, b) => a.volatility - b.volatility)
        .slice(0, 10),
    [songs]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const comparedIds = new Set(comparedSongs.map((s) => s.id));
    return songs
      .filter(
        (s) =>
          !comparedIds.has(s.id) &&
          (s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [songs, searchQuery, comparedSongs]);

  const chartData = useMemo(() => {
    return years.map((y, idx) => {
      const point: Record<string, number | null> = { year: y };
      comparedSongs.forEach((s) => {
        point[`s_${s.id}`] = s.ranks[idx];
      });
      return point;
    });
  }, [years, comparedSongs]);

  const yAxis = useMemo(
    () => getRankYAxisConfig(comparedSongs.flatMap((s) => s.ranks)),
    [comparedSongs]
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
          Trends &amp; Koersverloop
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Vergelijk nummers door 28 edities heen en ontdek stijgers, dalers, jojo&apos;s en rotsvaste klassiekers.
        </p>
      </div>

      {/* Multi-song rank comparator */}
      <section className="surface-card rounded-2xl p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Koersvergelijker per nummer (1999–2026)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Vergelijk tot 5 nummers op een automatisch schalende ranglijst-as (hoogste positie bovenaan).
            </p>
          </div>
          {comparedSongs.length < 5 && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nummer toevoegen…"
                className="w-full rounded-full border border-[var(--border)] bg-[var(--canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--text)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
              />
              {searchResults.length > 0 && (
                <div className="absolute right-0 top-full z-20 mt-1.5 w-full overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-1 shadow-xl">
                  {searchResults.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        onToggleCompare(s);
                        setSearchQuery("");
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-[var(--surface-subtle)]"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="truncate font-medium text-[var(--text)]">{s.title}</p>
                        <p className="truncate text-[11px] text-[var(--text-muted)]">{s.artist}</p>
                      </div>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Selected song pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          {comparedSongs.map((s, idx) => (
            <span
              key={s.id}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--canvas)] px-3 py-1 text-xs font-medium text-[var(--text)]"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }}
              />
              <button onClick={() => onSelectSong(s)} className="hover:underline">
                {s.title}
              </button>
              <span className="text-[var(--text-muted)]">· {s.artist}</span>
              <button
                onClick={() => onToggleCompare(s)}
                className="rounded-full p-0.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                aria-label={`Verwijder ${s.title}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {comparedSongs.length === 0 && (
            <p className="text-xs text-[var(--text-muted)]">
              Zoek hierboven een nummer om de koersgrafiek te bekijken.
            </p>
          )}
        </div>

        <div className="mt-5 h-72 w-full">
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
                tickFormatter={(v) => `#${v}`}
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                tickLine={false}
                axisLine={false}
                width={46}
              />
              <Tooltip
                content={
                  <ChartTooltip
                    valueFormatter={(value, name) => {
                      const id = Number(name.replace("s_", ""));
                      const song = comparedSongs.find((s) => s.id === id);
                      return [
                        value ? `#${value}` : "Niet in lijst",
                        song ? song.title : name,
                      ];
                    }}
                  />
                }
              />
              {comparedSongs.map((s, idx) => (
                <Line
                  key={s.id}
                  type="monotone"
                  dataKey={`s_${s.id}`}
                  stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                  connectNulls={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Biggest Climbers & Fallers */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Grootste stijgers in {year}
            </h2>
            <span className="text-xs text-[var(--text-muted)]">Top 12</span>
          </div>
          {biggestClimbers.length === 0 ? (
            <p className="py-6 text-xs text-[var(--text-muted)]">
              Geen stijgers beschikbaar voor {year} (eerste editie).
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {biggestClimbers.map((e) => (
                <div
                  key={e.song.id}
                  onClick={() => onSelectSong(e.song)}
                  className="group -mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition hover:bg-[var(--surface-subtle)]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--text)]">
                      {e.song.title}
                    </p>
                    <div className="truncate text-xs text-[var(--text-secondary)] tabular-nums">
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onSelectArtist(e.song.artist);
                        }}
                        className="hover:text-[var(--text)] hover:underline"
                      >
                        {e.song.artist}
                      </button>{" "}
                      · #{e.prevRank} → #{e.rank}
                    </div>
                  </div>
                  <div className="hidden sm:block">
                    <Sparkline ranks={e.song.ranks} width={68} height={20} scale="log" />
                  </div>
                  <StatusBadge status="up" delta={e.delta} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Grootste dalers in {year}
            </h2>
            <span className="text-xs text-[var(--text-muted)]">Top 12</span>
          </div>
          {biggestFallers.length === 0 ? (
            <p className="py-6 text-xs text-[var(--text-muted)]">
              Geen dalers beschikbaar voor {year} (eerste editie).
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {biggestFallers.map((e) => (
                <div
                  key={e.song.id}
                  onClick={() => onSelectSong(e.song)}
                  className="group -mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition hover:bg-[var(--surface-subtle)]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--text)]">
                      {e.song.title}
                    </p>
                    <div className="truncate text-xs text-[var(--text-secondary)] tabular-nums">
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onSelectArtist(e.song.artist);
                        }}
                        className="hover:text-[var(--text)] hover:underline"
                      >
                        {e.song.artist}
                      </button>{" "}
                      · #{e.prevRank} → #{e.rank}
                    </div>
                  </div>
                  <div className="hidden sm:block">
                    <Sparkline ranks={e.song.ranks} width={68} height={20} scale="log" />
                  </div>
                  <StatusBadge status="down" delta={e.delta} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Volatility: Jojo-nummers vs. Most Stable Evergreens */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Meest volatiele nummers (Jojo&apos;s)
            </h2>
            <span className="text-xs text-[var(--text-muted)]">≥ 10 edities</span>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {mostVolatile.map((s) => (
              <div
                key={s.id}
                onClick={() => onSelectSong(s)}
                className="group -mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition hover:bg-[var(--surface-subtle)]"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--text)]">{s.title}</p>
                  <p className="truncate text-xs text-[var(--text-secondary)] tabular-nums">
                    {s.artist} · {s.appearances}×
                  </p>
                </div>
                <Sparkline ranks={s.ranks} width={68} height={20} scale="log" />
                <div className="w-24 text-right tabular-nums">
                  <p className="text-xs font-semibold text-[var(--text)]">±{s.volatility}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    #{s.bestRank}–#{s.worstRank}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Meest stabiele Evergreens
            </h2>
            <span className="text-xs text-[var(--text-muted)]">Alle 28 edities</span>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {mostStableEvergreens.map((s) => (
              <div
                key={s.id}
                onClick={() => onSelectSong(s)}
                className="group -mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2.5 transition hover:bg-[var(--surface-subtle)]"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--text)]">{s.title}</p>
                  <p className="truncate text-xs text-[var(--text-secondary)] tabular-nums">
                    {s.artist} · gem. #{s.avgRank}
                  </p>
                </div>
                <Sparkline ranks={s.ranks} width={68} height={20} scale="local" />
                <div className="w-24 text-right tabular-nums">
                  <p className="text-xs font-semibold text-[var(--text)]">±{s.volatility}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    #{s.bestRank}–#{s.worstRank}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
