"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Song } from "@/lib/types";
import {
  getCountryStats,
  getDecadeEvolution,
  getDutchOriginEvolution,
  getLanguageStats,
  getReleaseYearStats,
} from "@/lib/analytics";
import { ChartTooltip } from "@/components/ui/ChartTooltip";

interface DnaViewProps {
  songs: Song[];
  years: number[];
  selectedYearIndex: number;
  countryNames: Record<string, string>;
}

const DECADE_SERIES = [
  { key: "d1950", label: "≤50s", color: "#71717A" },
  { key: "d1960", label: "60s", color: "#8B5CF6" },
  { key: "d1970", label: "70s", color: "#F59E0B" },
  { key: "d1980", label: "80s", color: "#E54865" },
  { key: "d1990", label: "90s", color: "#3B82F6" },
  { key: "d2000", label: "00s", color: "#10B981" },
  { key: "d2010", label: "10s", color: "#06B6D4" },
  { key: "d2020", label: "20s", color: "#EC4899" },
];

export function DnaView({
  songs,
  years,
  selectedYearIndex,
  countryNames,
}: DnaViewProps) {
  const year = years[selectedYearIndex];
  const [scope, setScope] = useState<"year" | "all">("year");
  const scopeArg = scope === "year" ? selectedYearIndex : "all";

  const releaseStats = useMemo(
    () => getReleaseYearStats(songs, scopeArg),
    [songs, scopeArg]
  );

  const goldenYears = useMemo(
    () => [...releaseStats].sort((a, b) => b.count - a.count).slice(0, 7),
    [releaseStats]
  );

  const decadeEvo = useMemo(() => getDecadeEvolution(songs, years), [songs, years]);

  const countryStats = useMemo(
    () =>
      getCountryStats(songs, scopeArg, countryNames)
        .filter((c) => c.code !== "UNKNOWN")
        .slice(0, 10),
    [songs, scopeArg, countryNames]
  );

  const languageStats = useMemo(
    () => getLanguageStats(songs, scopeArg).slice(0, 8),
    [songs, scopeArg]
  );

  const dutchEvo = useMemo(() => getDutchOriginEvolution(songs, years), [songs, years]);

  return (
    <div className="space-y-8">
      {/* Header + Scope toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
            DNA, Jaartalen &amp; Herkomst
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Verdeling van uitgavejaren, decennia, herkomstlanden en taal door de jaren heen.
          </p>
        </div>

        <div className="inline-flex self-start rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
          <button
            onClick={() => setScope("year")}
            className={`rounded-full px-3.5 py-1 text-xs font-medium tabular-nums transition ${
              scope === "year"
                ? "bg-[var(--text)] text-[var(--canvas)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text)]"
            }`}
          >
            Editie {year}
          </button>
          <button
            onClick={() => setScope("all")}
            className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
              scope === "all"
                ? "bg-[var(--text)] text-[var(--canvas)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text)]"
            }`}
          >
            Alle edities
          </button>
        </div>
      </div>

      {/* Release year histogram + Golden Years */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="surface-card rounded-2xl p-6 lg:col-span-8">
          <div className="mb-5">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Verdeling per uitgavejaar ({scope === "year" ? year : "alle unieke nummers"})
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Aantal nummers per releasejaar van 1924 tot 2026.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={releaseStats} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="year"
                  ticks={[1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]}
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
                  cursor={{ fill: "var(--surface-subtle)" }}
                  content={
                    <ChartTooltip
                      valueFormatter={(v) => [`${v ?? 0} nummers`, "Aantal"]}
                    />
                  }
                />
                <Bar dataKey="count" fill="var(--accent)" fillOpacity={0.85} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="surface-card rounded-2xl p-6 lg:col-span-4">
          <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
            Gouden muziekjaren
          </h2>
          <p className="mb-4 mt-0.5 text-xs text-[var(--text-muted)]">
            Meest vertegenwoordigde releasejaren
          </p>
          <div className="space-y-1.5">
            {goldenYears.map((g, i) => {
              const max = goldenYears[0]?.count || 1;
              const pct = Math.max(10, Math.round((g.count / max) * 100));
              return (
                <div
                  key={g.year}
                  className="relative flex items-center justify-between overflow-hidden rounded-xl px-3 py-2 text-xs tabular-nums"
                >
                  <div
                    className={`pointer-events-none absolute inset-y-0 left-0 rounded-xl ${
                      i === 0
                        ? "bg-[var(--accent-soft)]"
                        : "bg-zinc-900/[0.045] dark:bg-white/[0.05]"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                  <span className="relative font-semibold text-[var(--text)]">
                    {g.year}
                  </span>
                  <span className="relative text-[var(--text-secondary)]">
                    <strong className="font-semibold text-[var(--text)]">{g.count}</strong> · gem. #{g.avgRank}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Country & Language */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Herkomst van artiesten
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Top 10 landen ({scope === "year" ? `editie ${year}` : "alle noteringen"})
            </p>
          </div>
          <div className="space-y-1.5">
            {countryStats.map((c, idx) => {
              const max = countryStats[0]?.count || 1;
              const pct = Math.max(6, Math.round((c.count / max) * 100));
              return (
                <div
                  key={c.code}
                  className="relative flex items-center justify-between overflow-hidden rounded-xl px-3 py-2 text-sm tabular-nums"
                >
                  <div
                    className={`pointer-events-none absolute inset-y-0 left-0 rounded-xl ${
                      idx === 0
                        ? "bg-[var(--accent-soft)]"
                        : "bg-zinc-900/[0.045] dark:bg-white/[0.05]"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                  <span className="relative font-medium text-[var(--text)]">
                    {c.name}
                  </span>
                  <span className="relative text-xs text-[var(--text-secondary)]">
                    <strong className="font-semibold text-[var(--text)]">
                      {c.count.toLocaleString("nl-NL")}
                    </strong>{" "}
                    ({c.share}%)
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="surface-card rounded-2xl p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Taalverdeling
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Engels, Nederlands, Streektaal, Frans, Duits, Instrumentaal e.a.
            </p>
          </div>
          <div className="space-y-1.5">
            {languageStats.map((l, idx) => {
              const max = languageStats[0]?.count || 1;
              const pct = Math.max(6, Math.round((l.count / max) * 100));
              return (
                <div
                  key={l.language}
                  className="relative flex items-center justify-between overflow-hidden rounded-xl px-3 py-2 text-sm tabular-nums"
                >
                  <div
                    className={`pointer-events-none absolute inset-y-0 left-0 rounded-xl ${
                      idx === 0
                        ? "bg-[var(--accent-soft)]"
                        : "bg-zinc-900/[0.045] dark:bg-white/[0.05]"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                  <span className="relative font-medium text-[var(--text)]">
                    {l.language}
                  </span>
                  <span className="relative text-xs text-[var(--text-secondary)]">
                    <strong className="font-semibold text-[var(--text)]">
                      {l.count.toLocaleString("nl-NL")}
                    </strong>{" "}
                    ({l.share}%)
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Decade Evolution + Van Eigen Bodem */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="surface-card rounded-2xl p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Decennia door de jaren heen (1999–2026)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Verschuiving van muzikale tijdperken over 28 edities.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={decadeEvo} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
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
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }} />
                {DECADE_SERIES.map((d) => (
                  <Area
                    key={d.key}
                    type="monotone"
                    dataKey={d.key}
                    name={d.label}
                    stackId="1"
                    stroke={d.color}
                    fill={d.color}
                    fillOpacity={0.72}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="surface-card rounded-2xl p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Van eigen bodem: Nederlands vs. NL Engelstalig
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Aantal Nederlandse artiesten per editie, uitgesplitst naar taal.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dutchEvo} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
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
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }} />
                <Line
                  type="monotone"
                  dataKey="Totaal"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="Nederlandstalig"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="NL Engelstalig"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
