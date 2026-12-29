"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Search } from "lucide-react";
import type { Song } from "@/lib/types";
import { getLeavers, getMutationHistory, getYearEntries } from "@/lib/analytics";
import { MetricStrip } from "@/components/ui/KpiCard";
import { ChartTooltip } from "@/components/ui/ChartTooltip";

interface MutatiesViewProps {
  songs: Song[];
  years: number[];
  selectedYearIndex: number;
  onSelectSong: (song: Song) => void;
  onSelectArtist: (artist: string) => void;
}

type SubTab = "new" | "reentry" | "leavers";

export function MutatiesView({
  songs,
  years,
  selectedYearIndex,
  onSelectSong,
  onSelectArtist,
}: MutatiesViewProps) {
  const year = years[selectedYearIndex];
  const [subTab, setSubTab] = useState<SubTab>("new");
  const [filterQuery, setFilterQuery] = useState("");

  const history = useMemo(() => getMutationHistory(songs, years), [songs, years]);
  const entries = useMemo(
    () => getYearEntries(songs, selectedYearIndex),
    [songs, selectedYearIndex]
  );
  const leavers = useMemo(
    () => getLeavers(songs, selectedYearIndex),
    [songs, selectedYearIndex]
  );

  const newcomers = useMemo(
    () => entries.filter((e) => e.status === "new"),
    [entries]
  );
  const reentries = useMemo(
    () => entries.filter((e) => e.status === "reentry"),
    [entries]
  );

  const q = filterQuery.trim().toLowerCase();

  const filteredNewcomers = useMemo(
    () =>
      q
        ? newcomers.filter(
            (e) =>
              e.song.title.toLowerCase().includes(q) ||
              e.song.artist.toLowerCase().includes(q)
          )
        : newcomers,
    [newcomers, q]
  );

  const filteredReentries = useMemo(
    () =>
      q
        ? reentries.filter(
            (e) =>
              e.song.title.toLowerCase().includes(q) ||
              e.song.artist.toLowerCase().includes(q)
          )
        : reentries,
    [reentries, q]
  );

  const filteredLeavers = useMemo(
    () =>
      q
        ? leavers.filter(
            (e) =>
              e.song.title.toLowerCase().includes(q) ||
              e.song.artist.toLowerCase().includes(q)
          )
        : leavers,
    [leavers, q]
  );

  const turnoverPct = (((newcomers.length + reentries.length) / 2000) * 100).toFixed(1);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)] tabular-nums">
          Mutaties in {year}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Inzicht in echte debutanten, herintreders en nummers die uit de lijst verdwenen.
        </p>
      </div>

      {/* Unified Metric Strip */}
      <MetricStrip
        items={[
          {
            label: `Echte nieuwkomers (${year})`,
            value: newcomers.length,
            detail: newcomers[0]
              ? `Hoogste: #${newcomers[0].rank} ${newcomers[0].song.title}`
              : "Geen data",
            onClick: () => setSubTab("new"),
          },
          {
            label: `Herintreders (${year})`,
            value: reentries.length,
            detail: reentries[0]
              ? `Hoogste: #${reentries[0].rank} ${reentries[0].song.title}`
              : "Geen herintreders",
            onClick: () => setSubTab("reentry"),
          },
          {
            label: `Verlaters (${year})`,
            value: leavers.length,
            detail: leavers[0]
              ? `Hoogste uitvaller: #${leavers[0].prevRank} ${leavers[0].song.title}`
              : "Eerste editie (1999)",
            onClick: () => setSubTab("leavers"),
          },
          {
            label: "Vernieuwing van de lijst",
            value: selectedYearIndex === 0 ? "100%" : `${turnoverPct}%`,
            detail:
              selectedYearIndex === 0
                ? "Starteditie"
                : `${newcomers.length + reentries.length} nieuwe of teruggekeerde plekken`,
          },
        ]}
      />

      {/* Historical mutation chart */}
      <section className="surface-card rounded-2xl p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
            Doorstroom per editie (2000–2026)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Aantal echte debutanten versus herintreders per jaar (totaal = aantal verlaters).
          </p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={history} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="year"
                ticks={[2000, 2005, 2010, 2015, 2020, 2025]}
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
                cursor={{ fill: "var(--surface-subtle)", radius: 4 }}
                content={<ChartTooltip />}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Bar
                dataKey="newcomers"
                name="Echte nieuwkomers"
                stackId="a"
                fill="var(--accent)"
                fillOpacity={0.85}
              />
              <Bar
                dataKey="reentries"
                name="Herintreders"
                stackId="a"
                fill="#71717A"
                fillOpacity={0.45}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Sub-tabs + list */}
      <section className="surface-card overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-[var(--border)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--canvas)] p-1">
            <button
              onClick={() => setSubTab("new")}
              className={`rounded-full px-3.5 py-1 text-xs font-medium tabular-nums transition ${
                subTab === "new"
                  ? "bg-[var(--text)] text-[var(--canvas)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              Nieuwkomers ({newcomers.length})
            </button>
            <button
              onClick={() => setSubTab("reentry")}
              className={`rounded-full px-3.5 py-1 text-xs font-medium tabular-nums transition ${
                subTab === "reentry"
                  ? "bg-[var(--text)] text-[var(--canvas)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              Herintreders ({reentries.length})
            </button>
            <button
              onClick={() => setSubTab("leavers")}
              className={`rounded-full px-3.5 py-1 text-xs font-medium tabular-nums transition ${
                subTab === "leavers"
                  ? "bg-[var(--text)] text-[var(--canvas)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              Verlaters ({leavers.length})
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter op titel of artiest…"
              className="w-full rounded-full bg-[var(--surface-subtle)] py-1.5 pl-8 pr-3 text-xs text-[var(--text)] placeholder-[var(--text-muted)] outline-none"
            />
          </div>
        </div>

        <div className="max-h-[500px] divide-y divide-[var(--border)] overflow-y-auto px-6">
          {subTab === "new" &&
            filteredNewcomers.map((e) => (
              <div
                key={e.song.id}
                onClick={() => onSelectSong(e.song)}
                className="-mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-3 transition hover:bg-[var(--surface-subtle)]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="w-12 shrink-0 text-sm font-semibold text-[var(--text)] tabular-nums">
                    #{e.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text)]">
                      {e.song.title}
                    </p>
                    <button
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onSelectArtist(e.song.artist);
                      }}
                      className="truncate text-xs text-[var(--text-secondary)] hover:text-[var(--text)] hover:underline"
                    >
                      {e.song.artist}
                    </button>
                  </div>
                </div>
                <span className="shrink-0 text-xs text-[var(--text-muted)] tabular-nums">
                  {e.song.releaseYear}
                </span>
              </div>
            ))}

          {subTab === "reentry" &&
            filteredReentries.map((e) => (
              <div
                key={e.song.id}
                onClick={() => onSelectSong(e.song)}
                className="-mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-3 transition hover:bg-[var(--surface-subtle)]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="w-12 shrink-0 text-sm font-semibold text-[var(--text)] tabular-nums">
                    #{e.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text)]">
                      {e.song.title}
                    </p>
                    <button
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onSelectArtist(e.song.artist);
                      }}
                      className="truncate text-xs text-[var(--text-secondary)] hover:text-[var(--text)] hover:underline"
                    >
                      {e.song.artist}
                    </button>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 tabular-nums dark:text-amber-300">
                  {e.yearsAbsent} jaar weg
                </span>
              </div>
            ))}

          {subTab === "leavers" &&
            (filteredLeavers.length === 0 ? (
              <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                Geen verlaters gevonden.
              </p>
            ) : (
              filteredLeavers.map((e) => (
                <div
                  key={e.song.id}
                  onClick={() => onSelectSong(e.song)}
                  className="-mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-3 transition hover:bg-[var(--surface-subtle)]"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="w-16 shrink-0 text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                      was #{e.prevRank}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text)]">
                        {e.song.title}
                      </p>
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onSelectArtist(e.song.artist);
                        }}
                        className="truncate text-xs text-[var(--text-secondary)] hover:text-[var(--text)] hover:underline"
                      >
                        {e.song.artist}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {e.returnedLater && (
                      <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        Later terug
                      </span>
                    )}
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">
                      {e.song.releaseYear}
                    </span>
                  </div>
                </div>
              ))
            ))}
        </div>
      </section>
    </div>
  );
}
