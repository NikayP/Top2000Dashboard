"use client";

import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, ListOrdered, Radio, Search } from "lucide-react";
import type { EntryStatus, Song } from "@/lib/types";
import { getBroadcast2026, getYearEntries } from "@/lib/analytics";
import { StatusBadge } from "../ui/StatusBadge";
import { Sparkline } from "../ui/Sparkline";

interface EditieViewProps {
  songs: Song[];
  years: number[];
  selectedYearIndex: number;
  countryNames: Record<string, string>;
  onSelectSong: (song: Song) => void;
  onSelectArtist: (artist: string) => void;
}

const PAGE_SIZE = 50;

export function EditieView({
  songs,
  years,
  selectedYearIndex,
  countryNames,
  onSelectSong,
  onSelectArtist,
}: EditieViewProps) {
  const year = years[selectedYearIndex];
  const is2026 = year === 2026;

  const [mode, setMode] = useState<"lijst" | "uitzending">("lijst");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<EntryStatus | "all" | "evergreen">("all");
  const [decadeFilter, setDecadeFilter] = useState<string>("all");
  const [countryFilter, setCountryFilter] = useState<string>("all");
  const [page, setPage] = useState(0);

  const entries = useMemo(
    () => getYearEntries(songs, selectedYearIndex),
    [songs, selectedYearIndex]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (q) {
        const hit =
          e.song.title.toLowerCase().includes(q) ||
          e.song.artist.toLowerCase().includes(q) ||
          String(e.rank) === q;
        if (!hit) return false;
      }
      if (statusFilter === "evergreen") {
        if (!e.song.isEvergreen) return false;
      } else if (statusFilter !== "all" && e.status !== statusFilter) {
        return false;
      }
      if (decadeFilter !== "all") {
        const dec = Number(decadeFilter);
        if (dec === 1950 ? e.song.decade > 1950 : e.song.decade !== dec) return false;
      }
      if (countryFilter !== "all" && e.song.country !== countryFilter) return false;
      return true;
    });
  }, [entries, search, statusFilter, decadeFilter, countryFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const broadcastDays = useMemo(() => {
    if (!is2026) return [];
    return getBroadcast2026(songs, selectedYearIndex);
  }, [is2026, songs, selectedYearIndex]);

  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const currentDay = broadcastDays[Math.min(selectedDayIdx, Math.max(0, broadcastDays.length - 1))];

  return (
    <div className="space-y-6">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)] tabular-nums">
            Lijst van {year}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)] tabular-nums">
            {filtered.length.toLocaleString("nl-NL")} van 2.000 nummers zichtbaar
          </p>
        </div>

        {is2026 && (
          <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              onClick={() => setMode("lijst")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                mode === "lijst"
                  ? "bg-[var(--text)] text-[var(--canvas)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              <ListOrdered className="h-3.5 w-3.5" />
              Ranglijst
            </button>
            <button
              onClick={() => setMode("uitzending")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                mode === "uitzending"
                  ? "bg-[var(--text)] text-[var(--canvas)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              Uitzendschema 2026
            </button>
          </div>
        )}
      </div>

      {mode === "uitzending" && is2026 ? (
        <div className="space-y-5">
          {/* Day selector */}
          <div className="flex flex-wrap gap-1.5">
            {broadcastDays.map((d, idx) => (
              <button
                key={d.day}
                onClick={() => setSelectedDayIdx(idx)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium tabular-nums transition ${
                  idx === selectedDayIdx
                    ? "bg-[var(--text)] text-[var(--canvas)]"
                    : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                }`}
              >
                {d.day.slice(8)} dec
              </button>
            ))}
          </div>

          {/* Hour blocks */}
          {currentDay && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {currentDay.hours.map((h) => (
                <div key={h.hour} className="surface-card rounded-2xl p-5">
                  <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <div className="text-sm font-semibold text-[var(--text)] tabular-nums">
                      {h.hour}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] tabular-nums">
                      {h.items.length} tracks · gem. {h.avgRelease} · {h.nlCount} NL
                    </div>
                  </div>
                  <div className="divide-y divide-[var(--border)]">
                    {h.items.map((item) => (
                      <button
                        key={item.song.id}
                        onClick={() => onSelectSong(item.song)}
                        className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-[var(--surface-subtle)]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="w-11 shrink-0 text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                            #{item.rank}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-[var(--text)]">
                              {item.song.title}
                            </div>
                            <div className="truncate text-xs text-[var(--text-secondary)]">
                              {item.song.artist}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 text-xs text-[var(--text-muted)] tabular-nums">
                          {item.song.releaseYear}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="surface-card flex flex-wrap items-center gap-2.5 rounded-2xl p-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Filter op titel, artiest of positie…"
                className="w-full rounded-xl bg-[var(--surface-subtle)] py-2 pl-9 pr-3 text-xs text-[var(--text)] placeholder-[var(--text-muted)] outline-none transition focus:ring-1 focus:ring-[var(--border-strong)]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as EntryStatus | "all" | "evergreen");
                setPage(0);
              }}
              aria-label="Filter op status"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] outline-none"
            >
              <option value="all">Alle statussen</option>
              <option value="new">Nieuwkomers</option>
              <option value="reentry">Herintreders</option>
              <option value="up">Stijgers</option>
              <option value="down">Dalers</option>
              <option value="evergreen">Evergreens (28/28)</option>
            </select>

            <select
              value={decadeFilter}
              onChange={(e) => {
                setDecadeFilter(e.target.value);
                setPage(0);
              }}
              aria-label="Filter op decennium"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] outline-none"
            >
              <option value="all">Alle decennia</option>
              <option value="1950">≤ 1950s</option>
              <option value="1960">1960s</option>
              <option value="1970">1970s</option>
              <option value="1980">1980s</option>
              <option value="1990">1990s</option>
              <option value="2000">2000s</option>
              <option value="2010">2010s</option>
              <option value="2020">2020s</option>
            </select>

            <select
              value={countryFilter}
              onChange={(e) => {
                setCountryFilter(e.target.value);
                setPage(0);
              }}
              aria-label="Filter op land"
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)] outline-none"
            >
              <option value="all">Alle landen</option>
              {["NL", "GB", "US", "BE", "CA", "AU", "IE", "SE", "DE", "FR"].map((c) => (
                <option key={c} value={c}>
                  {countryNames[c] || c}
                </option>
              ))}
            </select>
          </div>

          {/* Table */}
          <div className="surface-card overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs font-medium text-[var(--text-muted)]">
                    <th className="w-16 py-3.5 pl-5 pr-2">#</th>
                    <th className="w-24 px-2 py-3.5">Verloop</th>
                    <th className="px-3 py-3.5">Nummer &amp; artiest</th>
                    <th className="hidden w-20 px-3 py-3.5 md:table-cell">Jaar</th>
                    <th className="hidden w-28 px-3 py-3.5 lg:table-cell">Land</th>
                    <th className="hidden w-28 px-3 py-3.5 sm:table-cell">Koers</th>
                    <th className="w-20 py-3.5 pl-2 pr-5 text-right">Edities</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {pageItems.map((entry) => (
                    <tr
                      key={entry.song.id}
                      onClick={() => onSelectSong(entry.song)}
                      className="group cursor-pointer transition hover:bg-[var(--surface-subtle)]"
                    >
                      <td className="py-3 pl-5 pr-2 text-sm font-semibold text-[var(--text)] tabular-nums">
                        {entry.rank}
                      </td>
                      <td className="px-2 py-3">
                        <StatusBadge
                          status={entry.status}
                          delta={entry.delta}
                          yearsAbsent={entry.yearsAbsent}
                        />
                      </td>
                      <td className="max-w-xs px-3 py-3 sm:max-w-md">
                        <div className="truncate font-medium text-[var(--text)]">
                          {entry.song.title}
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectArtist(entry.song.artist);
                          }}
                          className="truncate text-xs text-[var(--text-secondary)] transition hover:text-[var(--text)] hover:underline"
                        >
                          {entry.song.artist}
                        </button>
                      </td>
                      <td className="hidden px-3 py-3 text-xs text-[var(--text-secondary)] tabular-nums md:table-cell">
                        {entry.song.releaseYear}
                      </td>
                      <td className="hidden px-3 py-3 text-xs text-[var(--text-secondary)] lg:table-cell">
                        {countryNames[entry.song.country] || "—"}
                      </td>
                      <td className="hidden px-3 py-3 sm:table-cell">
                        <Sparkline ranks={entry.song.ranks} width={76} height={22} scale="log" />
                      </td>
                      <td className="py-3 pl-2 pr-5 text-right text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                        {entry.song.appearances}×
                      </td>
                    </tr>
                  ))}
                  {pageItems.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 text-center text-sm text-[var(--text-muted)]"
                      >
                        Geen nummers gevonden voor deze filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-[var(--border)] px-5 py-3 text-xs text-[var(--text-muted)]">
              <span className="tabular-nums">
                Pagina {safePage + 1} van {totalPages} ({filtered.length.toLocaleString("nl-NL")} resultaten)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={safePage === 0}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text)] transition hover:bg-[var(--surface-subtle)] disabled:opacity-35"
                  aria-label="Vorige pagina"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={safePage >= totalPages - 1}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text)] transition hover:bg-[var(--surface-subtle)] disabled:opacity-35"
                  aria-label="Volgende pagina"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
