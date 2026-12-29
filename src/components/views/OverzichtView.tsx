"use client";

import React, { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Song, TabId } from "@/lib/types";
import {
  getArtistLeaderboard,
  getLeavers,
  getYearEntries,
} from "@/lib/analytics";
import { MetricStrip } from "../ui/KpiCard";
import { StatusBadge } from "../ui/StatusBadge";
import { Sparkline } from "../ui/Sparkline";
import { ChartTooltip } from "../ui/ChartTooltip";

interface OverzichtViewProps {
  songs: Song[];
  years: number[];
  selectedYearIndex: number;
  includeCollabs: boolean;
  onSelectSong: (song: Song) => void;
  onSelectArtist: (artist: string) => void;
  onNavigateTab: (tab: TabId) => void;
}

export function OverzichtView({
  songs,
  years,
  selectedYearIndex,
  includeCollabs,
  onSelectSong,
  onSelectArtist,
  onNavigateTab,
}: OverzichtViewProps) {
  const year = years[selectedYearIndex];

  const entries = useMemo(
    () => getYearEntries(songs, selectedYearIndex),
    [songs, selectedYearIndex]
  );

  const leavers = useMemo(
    () => getLeavers(songs, selectedYearIndex),
    [songs, selectedYearIndex]
  );

  const artists = useMemo(
    () => getArtistLeaderboard(songs, selectedYearIndex, includeCollabs),
    [songs, selectedYearIndex, includeCollabs]
  );

  const stats = useMemo(() => {
    const newcomers = entries.filter((e) => e.status === "new");
    const reentries = entries.filter((e) => e.status === "reentry");
    const climbers = entries
      .filter((e) => e.delta !== null && e.delta > 0)
      .sort((a, b) => (b.delta || 0) - (a.delta || 0));
    const fallers = entries
      .filter((e) => e.delta !== null && e.delta < 0)
      .sort((a, b) => (a.delta || 0) - (b.delta || 0));

    const avgReleaseYear = Math.round(
      entries.reduce((acc, e) => acc + e.song.releaseYear, 0) / Math.max(1, entries.length)
    );
    const nlCount = entries.filter((e) => e.song.country === "NL").length;
    const nlShare = ((nlCount / Math.max(1, entries.length)) * 100).toFixed(1);

    const decadeMap = new Map<number, number>();
    for (const e of entries) {
      const d = Math.max(1950, Math.min(2020, e.song.decade));
      decadeMap.set(d, (decadeMap.get(d) || 0) + 1);
    }
    const decades = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020].map((d) => ({
      decade: d === 1950 ? "≤'50s" : `'${String(d).slice(2)}s`,
      aantal: decadeMap.get(d) || 0,
    }));

    return {
      newcomers,
      reentries,
      climbers,
      fallers,
      avgReleaseYear,
      nlCount,
      nlShare,
      decades,
    };
  }, [entries]);

  const numberOne = entries[0];
  const topArtist = artists[0];
  const topClimber = stats.climbers[0];
  const evergreensCount = useMemo(
    () => songs.filter((s) => s.isEvergreen).length,
    [songs]
  );

  const top10 = entries.slice(0, 10);
  const topArtists = artists.slice(0, 7);
  const maxArtistCount = topArtists[0]?.count || 1;

  return (
    <div className="space-y-8">
      {/* Editorial Edition Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[var(--text-muted)]">
            NPO Radio 2 Top 2000
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[var(--text)] tabular-nums">
            Editie {year}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)] tabular-nums">
            Gemiddeld bouwjaar {stats.avgReleaseYear} ({year - stats.avgReleaseYear} jaar oud) ·{" "}
            {evergreensCount} Evergreens in alle 28 edities
          </p>
        </div>

        {numberOne && (
          <button
            onClick={() => onSelectSong(numberOne.song)}
            className="surface-card group flex items-center gap-3.5 rounded-2xl px-4 py-3 text-left transition hover:bg-[var(--surface-subtle)]"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-sm font-semibold text-[var(--accent)] tabular-nums">
              #1
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[var(--text)]">
                {numberOne.song.title}
              </div>
              <div className="truncate text-xs text-[var(--text-secondary)] tabular-nums">
                {numberOne.song.artist} · {numberOne.song.releaseYear}
              </div>
            </div>
          </button>
        )}
      </div>

      {/* Unified Metric Strip */}
      <MetricStrip
        items={[
          {
            label: `Hofleverancier ${year}`,
            value: topArtist ? topArtist.name : "—",
            detail: topArtist
              ? `${topArtist.count} noteringen · piek #${topArtist.bestRank}`
              : undefined,
            onClick: topArtist ? () => onSelectArtist(topArtist.name) : undefined,
          },
          {
            label: "Nieuw & herintreders",
            value:
              selectedYearIndex === 0
                ? "2.000"
                : `${stats.newcomers.length} + ${stats.reentries.length}`,
            detail:
              selectedYearIndex === 0
                ? "Eerste editie (1999)"
                : `${leavers.length} verlaters t.o.v. ${years[selectedYearIndex - 1]}`,
            onClick: () => onNavigateTab("mutaties"),
          },
          {
            label: "Snelste stijger",
            value: topClimber ? `+${topClimber.delta}` : "—",
            detail: topClimber
              ? `${topClimber.song.artist} — ${topClimber.song.title}`
              : "Geen voorgaand jaar",
            onClick: topClimber ? () => onSelectSong(topClimber.song) : undefined,
          },
          {
            label: "Van eigen bodem",
            value: `${stats.nlShare}%`,
            detail: `${stats.nlCount} Nederlandse noteringen`,
            onClick: () => onNavigateTab("dna"),
          },
        ]}
      />

      {/* Main Bento Grid: Top 10 + Hofleveranciers & Decennia */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Top 10 */}
        <section className="surface-card flex flex-col rounded-2xl p-6 lg:col-span-7">
          <div className="mb-5 flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
                Top 10 van {year}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Klik op een nummer voor het volledige 28-jarige koersverloop (logaritmische sparkline)
              </p>
            </div>
            <button
              onClick={() => onNavigateTab("editie")}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text)]"
            >
              Alle 2.000
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {top10.map((entry) => (
              <div
                key={entry.song.id}
                onClick={() => onSelectSong(entry.song)}
                className="group -mx-2 flex cursor-pointer items-center gap-3.5 rounded-xl px-2 py-3 transition hover:bg-[var(--surface-subtle)]"
              >
                <span
                  className={`w-6 shrink-0 text-right text-sm font-semibold tabular-nums ${
                    entry.rank === 1 ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                  }`}
                >
                  {String(entry.rank).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-[var(--text)]">
                    {entry.song.title}
                  </div>
                  <div className="truncate text-xs text-[var(--text-secondary)] tabular-nums">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectArtist(entry.song.artist);
                      }}
                      className="transition hover:text-[var(--text)] hover:underline"
                    >
                      {entry.song.artist}
                    </button>{" "}
                    · {entry.song.releaseYear}
                  </div>
                </div>
                <div className="hidden shrink-0 sm:block">
                  <Sparkline ranks={entry.song.ranks} width={84} height={24} scale="log" />
                </div>
                <div className="flex w-16 shrink-0 justify-end">
                  <StatusBadge
                    status={entry.status}
                    delta={entry.delta}
                    yearsAbsent={entry.yearsAbsent}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right Column: Hofleveranciers + Decennia */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          {/* Hofleveranciers with subtle inline background bars */}
          <section className="surface-card rounded-2xl p-6">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
                  Hofleveranciers {year}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Meeste noteringen in deze editie
                </p>
              </div>
              <button
                onClick={() => onNavigateTab("artiesten")}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text)]"
              >
                Artiesten
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              {topArtists.map((artist, idx) => {
                const pct = Math.max(8, Math.round((artist.count / maxArtistCount) * 100));
                return (
                  <button
                    key={artist.name}
                    onClick={() => onSelectArtist(artist.name)}
                    className="group relative flex w-full items-center justify-between overflow-hidden rounded-xl px-3 py-2 text-left transition hover:bg-[var(--surface-subtle)]"
                  >
                    <div
                      className={`pointer-events-none absolute inset-y-0 left-0 rounded-xl transition-all ${
                        idx === 0
                          ? "bg-[var(--accent-soft)]"
                          : "bg-zinc-900/[0.045] dark:bg-white/[0.05]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative flex min-w-0 items-center gap-2.5">
                      <span className="w-4 text-xs font-medium text-[var(--text-muted)] tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="truncate text-sm font-medium text-[var(--text)]">
                        {artist.name}
                      </span>
                    </div>
                    <span className="relative shrink-0 pl-3 text-sm font-semibold text-[var(--text)] tabular-nums">
                      {artist.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Decade Distribution */}
          <section className="surface-card flex-1 rounded-2xl p-6">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
                  Decennia in {year}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Verdeling van de 2.000 nummers naar uitgavejaar
                </p>
              </div>
              <button
                onClick={() => onNavigateTab("dna")}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text)]"
              >
                DNA
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.decades}
                  margin={{ top: 6, right: 4, left: -22, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--border)"
                  />
                  <XAxis
                    dataKey="decade"
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "var(--surface-subtle)", radius: 6 }}
                    content={
                      <ChartTooltip
                        valueFormatter={(v) => [`${v ?? 0} nummers`, "Aantal"]}
                      />
                    }
                  />
                  <Bar
                    dataKey="aantal"
                    fill="var(--accent)"
                    fillOpacity={0.85}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>

      {/* Bottom 3-column Highlights: Stijgers, Dalers, Nieuwkomers */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {/* Top Climbers */}
        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Grootste stijgers
            </h3>
            <button
              onClick={() => onNavigateTab("trends")}
              className="text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text)]"
            >
              Trends →
            </button>
          </div>
          {stats.climbers.length === 0 ? (
            <p className="py-6 text-xs text-[var(--text-muted)]">
              Niet beschikbaar voor 1999.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {stats.climbers.slice(0, 5).map((e) => (
                <button
                  key={e.song.id}
                  onClick={() => onSelectSong(e.song)}
                  className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-[var(--surface-subtle)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[var(--text)]">
                      {e.song.title}
                    </div>
                    <div className="truncate text-xs text-[var(--text-secondary)] tabular-nums">
                      {e.song.artist} · #{e.prevRank} → #{e.rank}
                    </div>
                  </div>
                  <StatusBadge status="up" delta={e.delta} />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Top Fallers */}
        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Grootste dalers
            </h3>
            <button
              onClick={() => onNavigateTab("trends")}
              className="text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text)]"
            >
              Trends →
            </button>
          </div>
          {stats.fallers.length === 0 ? (
            <p className="py-6 text-xs text-[var(--text-muted)]">
              Niet beschikbaar voor 1999.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {stats.fallers.slice(0, 5).map((e) => (
                <button
                  key={e.song.id}
                  onClick={() => onSelectSong(e.song)}
                  className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-[var(--surface-subtle)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[var(--text)]">
                      {e.song.title}
                    </div>
                    <div className="truncate text-xs text-[var(--text-secondary)] tabular-nums">
                      {e.song.artist} · #{e.prevRank} → #{e.rank}
                    </div>
                  </div>
                  <StatusBadge status="down" delta={e.delta} />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Highest Newcomers */}
        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Hoogste nieuwkomers
            </h3>
            <button
              onClick={() => onNavigateTab("mutaties")}
              className="text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text)]"
            >
              Mutaties →
            </button>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {stats.newcomers.slice(0, 5).map((e) => (
              <button
                key={e.song.id}
                onClick={() => onSelectSong(e.song)}
                className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-[var(--surface-subtle)]"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[var(--text)]">
                    {e.song.title}
                  </div>
                  <div className="truncate text-xs text-[var(--text-secondary)] tabular-nums">
                    {e.song.artist} · {e.song.releaseYear}
                  </div>
                </div>
                <span className="shrink-0 text-xs font-semibold text-[var(--text)] tabular-nums">
                  #{e.rank}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
