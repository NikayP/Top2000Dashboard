"use client";

import React, { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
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
import { getArtistLeaderboard, getArtistTimeline } from "@/lib/analytics";
import { ChartTooltip } from "../ui/ChartTooltip";

interface ArtiestenViewProps {
  songs: Song[];
  years: number[];
  selectedYearIndex: number;
  countryNames: Record<string, string>;
  includeCollabs: boolean;
  onToggleCollabs: (v: boolean) => void;
  onSelectArtist: (artist: string) => void;
}

const LINE_COLORS = ["#E54865", "#3B82F6", "#10B981", "#F59E0B", "#8B5CF6"];

export function ArtiestenView({
  songs,
  years,
  selectedYearIndex,
  countryNames,
  includeCollabs,
  onToggleCollabs,
  onSelectArtist,
}: ArtiestenViewProps) {
  const year = years[selectedYearIndex];
  const [scope, setScope] = useState<"year" | "all">("year");
  const [sortBy, setSortBy] = useState<"count" | "points">("count");
  const [metric, setMetric] = useState<"count" | "points">("count");
  const [search, setSearch] = useState("");
  const [compared, setCompared] = useState<string[]>([
    "Queen",
    "Beatles",
    "Coldplay",
    "BLØF",
  ]);
  const [addQuery, setAddQuery] = useState("");

  const leaderboard = useMemo(() => {
    const list = getArtistLeaderboard(
      songs,
      scope === "year" ? selectedYearIndex : "all",
      includeCollabs
    );
    if (sortBy === "points") {
      return [...list].sort((a, b) => b.points - a.points);
    }
    return list;
  }, [songs, scope, selectedYearIndex, includeCollabs, sortBy]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const res = q
      ? leaderboard.filter((a) => a.name.toLowerCase().includes(q))
      : leaderboard;
    return res.slice(0, 80);
  }, [leaderboard, search]);

  const timeline = useMemo(
    () => getArtistTimeline(songs, years, compared, includeCollabs, metric),
    [songs, years, compared, includeCollabs, metric]
  );

  const suggestions = useMemo(() => {
    const q = addQuery.trim().toLowerCase();
    if (!q) return [];
    const set = new Set(compared);
    return leaderboard
      .filter((a) => !set.has(a.name) && a.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [addQuery, leaderboard, compared]);

  const toggleCompare = (name: string) => {
    setCompared((prev) => {
      if (prev.includes(name)) return prev.filter((x) => x !== name);
      if (prev.length >= 5) return [...prev.slice(1), name];
      return [...prev, name];
    });
  };

  const maxCount = filtered[0]?.count || 1;

  return (
    <div className="space-y-8">
      {/* Header + Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
            Artiesten &amp; Hofleveranciers
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Vergelijk aanwezigheid en punten per editie of over de hele geschiedenis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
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
              All-time
            </button>
          </div>

          <button
            onClick={() => onToggleCollabs(!includeCollabs)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              includeCollabs
                ? "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)]"
                : "border-[var(--border)] bg-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {includeCollabs ? "Incl. samenwerkingen" : "Alleen exacte credit"}
          </button>
        </div>
      </div>

      {/* Multi-artist timeline comparator */}
      <section className="surface-card rounded-2xl p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Ontwikkeling door de jaren heen (1999–2026)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Vergelijk tot 5 artiesten op aantal noteringen of gewogen punten per jaar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--canvas)] p-0.5">
              <button
                onClick={() => setMetric("count")}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  metric === "count"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                Aantal
              </button>
              <button
                onClick={() => setMetric("points")}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  metric === "points"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                Punten
              </button>
            </div>

            {compared.length < 5 && (
              <div className="relative w-52">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  value={addQuery}
                  onChange={(e) => setAddQuery(e.target.value)}
                  placeholder="Artiest toevoegen…"
                  className="w-full rounded-full border border-[var(--border)] bg-[var(--canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--text)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
                />
                {suggestions.length > 0 && (
                  <div className="absolute right-0 top-full z-20 mt-1.5 w-full overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-1 shadow-xl">
                    {suggestions.map((a) => (
                      <button
                        key={a.name}
                        onClick={() => {
                          toggleCompare(a.name);
                          setAddQuery("");
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                      >
                        <span className="truncate">{a.name}</span>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Selected artist pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          {compared.map((name, idx) => (
            <span
              key={name}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--canvas)] px-3 py-1 text-xs font-medium text-[var(--text)]"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }}
              />
              <button onClick={() => onSelectArtist(name)} className="hover:underline">
                {name}
              </button>
              <button
                onClick={() => toggleCompare(name)}
                className="rounded-full p-0.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                aria-label={`Verwijder ${name}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="mt-5 h-68 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={timeline} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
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
                allowDecimals={false}
              />
              <Tooltip
                content={
                  <ChartTooltip
                    valueFormatter={(v, name) => [
                      typeof v === "number" ? v.toLocaleString("nl-NL") : String(v ?? 0),
                      name,
                    ]}
                  />
                }
              />
              {compared.map((name, idx) => (
                <Line
                  key={name}
                  type="monotone"
                  dataKey={name}
                  stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Leaderboard Table */}
      <section className="surface-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-[var(--border)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Ranglijst {scope === "year" ? year : "1999–2026"}
            </h2>
            <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-xs">
              <button
                onClick={() => setSortBy("count")}
                className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                  sortBy === "count"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Aantal
              </button>
              <button
                onClick={() => setSortBy("points")}
                className={`rounded-full px-2.5 py-0.5 font-medium transition ${
                  sortBy === "points"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Punten
              </button>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Zoek artiest…"
              className="w-full rounded-full bg-[var(--surface-subtle)] py-1.5 pl-8 pr-3 text-xs text-[var(--text)] placeholder-[var(--text-muted)] outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-xs font-medium text-[var(--text-muted)]">
                <th className="w-14 py-3 pl-6 pr-2">#</th>
                <th className="px-3 py-3">Artiest</th>
                <th className="hidden px-3 py-3 md:table-cell">Land</th>
                <th className="w-44 px-3 py-3">Noteringen</th>
                <th className="hidden w-24 px-3 py-3 text-right sm:table-cell">Gem. plek</th>
                <th className="hidden w-28 px-3 py-3 text-right lg:table-cell">Punten</th>
                <th className="w-28 py-3 pl-3 pr-6 text-right">Vergelijk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filtered.map((row, idx) => {
                const isCompared = compared.includes(row.name);
                const pct = Math.max(4, Math.round((row.count / maxCount) * 100));
                return (
                  <tr
                    key={row.name}
                    onClick={() => onSelectArtist(row.name)}
                    className="cursor-pointer transition hover:bg-[var(--surface-subtle)]"
                  >
                    <td className="py-3 pl-6 pr-2 text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-[var(--text)]">{row.name}</div>
                      <div className="truncate text-xs text-[var(--text-muted)]">
                        Hoogste: #{row.bestRank} {row.bestSongTitle}
                      </div>
                    </td>
                    <td className="hidden px-3 py-3 text-xs text-[var(--text-secondary)] md:table-cell">
                      {countryNames[row.country] || "—"}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        <span className="w-10 text-sm font-semibold text-[var(--text)] tabular-nums">
                          {row.count}
                        </span>
                        <div className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-subtle)] sm:block">
                          <div
                            className="h-full rounded-full bg-[var(--text)]/25"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3 py-3 text-right text-xs text-[var(--text-secondary)] tabular-nums sm:table-cell">
                      #{row.avgRank}
                    </td>
                    <td className="hidden px-3 py-3 text-right text-xs text-[var(--text-secondary)] tabular-nums lg:table-cell">
                      {row.points.toLocaleString("nl-NL")}
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCompare(row.name);
                        }}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                          isCompared
                            ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                        }`}
                      >
                        {isCompared ? "In grafiek" : "+ Vergelijk"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
