"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, ChevronDown, Search, Shuffle } from "lucide-react";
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
import {
  buildArtistSeriesList,
  computeDirectArtistMatch,
  computeDirectSongMatch,
  findArtistMatches,
  findSongMatches,
  getDiscoveryArtistPairs,
  getDiscoverySongPairs,
  getSameArtistHint,
  type DiscoveryCategory,
  type DiscoveryScope,
  type MatchMode,
} from "@/lib/correlations";
import { getRankYAxisConfig } from "@/lib/rankAxis";
import { ChartTooltip } from "@/components/ui/ChartTooltip";

interface CorrelatiesViewProps {
  songs: Song[];
  years: number[];
  selectedYearIndex: number;
  countryNames: Record<string, string>;
  includeCollabs: boolean;
  liveSong: Song | null;
  initialSong: Song | null;
  initialArtist: string | null;
  onSelectSong: (song: Song) => void;
  onSelectArtist: (artist: string) => void;
}

const COLOR_A = "#E54865";
const COLOR_B = "#3B82F6";
const PAGE_STEP = 9;

/**
 * Dual-line sparkline using logarithmic rank scaling (so moves inside the Top 200
 * remain clearly visible instead of being squished flat by an early #1500 debut).
 */
function DuoSparkline({
  seriesA,
  seriesB,
  isRank = true,
  width = 132,
  height = 38,
}: {
  seriesA: (number | null)[];
  seriesB: (number | null)[];
  isRank?: boolean;
  width?: number;
  height?: number;
}) {
  const buildPath = (values: (number | null)[]) => {
    const transformed = values.map((v) =>
      v === null ? null : isRank ? Math.log10(Math.max(1, v)) : v
    );
    const valid = transformed.filter((v): v is number => v !== null);
    if (valid.length < 2) return "";
    const min = Math.min(...valid);
    const max = Math.max(...valid);
    const span = max - min || 1;
    const padX = 2;
    const padY = 4;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const parts: string[] = [];
    let drawing = false;
    for (let i = 0; i < transformed.length; i++) {
      const v = transformed[i];
      if (v === null) {
        drawing = false;
        continue;
      }
      const x = padX + (i / Math.max(1, transformed.length - 1)) * innerW;
      const norm = (v - min) / span;
      // For ranks: smaller log10(rank) = higher position = near top (padY)
      const y = isRank ? padY + norm * innerH : padY + (1 - norm) * innerH;
      parts.push(`${drawing ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`);
      drawing = true;
    }
    return parts.join(" ");
  };

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <path
        d={buildPath(seriesA)}
        fill="none"
        stroke={COLOR_A}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={buildPath(seriesB)}
        fill="none"
        stroke={COLOR_B}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={0.85}
      />
    </svg>
  );
}

export function CorrelatiesView({
  songs,
  years,
  countryNames,
  includeCollabs,
  liveSong,
  initialSong,
  initialArtist,
  onSelectSong,
  onSelectArtist,
}: CorrelatiesViewProps) {
  const topRef = useRef<HTMLDivElement>(null);

  const [entity, setEntity] = useState<"songs" | "artists">(
    initialArtist && !initialSong ? "artists" : "songs"
  );
  const [matchMode, setMatchMode] = useState<MatchMode>("similar");
  const [includeSameArtist, setIncludeSameArtist] = useState(false);
  const [sharedScale, setSharedScale] = useState(false);
  const [followLive, setFollowLive] = useState<boolean>(
    !initialSong && !initialArtist
  );

  // Discovery grid controls
  const [discoveryTab, setDiscoveryTab] = useState<DiscoveryCategory | "artists">(
    "rising"
  );
  const [discoveryScope, setDiscoveryScope] = useState<DiscoveryScope>("top250");
  const [visibleCards, setVisibleCards] = useState<number>(PAGE_STEP);
  const [shuffleSeed, setShuffleSeed] = useState<number>(0);

  // Artist series
  const artistList = useMemo(
    () => buildArtistSeriesList(songs, years, includeCollabs),
    [songs, years, includeCollabs]
  );

  // Curated discovery pairs (computed once per tab+scope, up to 45 pairs so "Toon meer" & "Verras me" feel rich!)
  const discoverySongPairs = useMemo(() => {
    if (discoveryTab === "artists") return [];
    return getDiscoverySongPairs(songs, years, discoveryTab, discoveryScope, 45);
  }, [songs, years, discoveryTab, discoveryScope]);

  const discoveryArtistPairs = useMemo(() => {
    return getDiscoveryArtistPairs(artistList, years, discoveryScope, 36);
  }, [artistList, years, discoveryScope]);

  // Pool for "Verras me" (mix of top peaks, rising, opposites — completely data-driven!)
  const surpriseSongPool = useMemo(() => {
    const p1 = getDiscoverySongPairs(songs, years, "peaks", "top250", 15);
    const p2 = getDiscoverySongPairs(songs, years, "rising", "top250", 15);
    const p3 = getDiscoverySongPairs(songs, years, "opposites", "top250", 15);
    return [...p1, ...p2, ...p3];
  }, [songs, years]);

  const defaultPair = surpriseSongPool[0];

  // Song selection state
  const [anchorSongId, setAnchorSongId] = useState<number>(
    () =>
      initialSong?.id ??
      liveSong?.id ??
      defaultPair?.songA.id ??
      songs[0]?.id ??
      1
  );
  const [selectedSongMatchId, setSelectedSongMatchId] = useState<number | null>(
    () => (initialSong || liveSong ? null : defaultPair?.songB.id ?? null)
  );
  const [songQuery, setSongQuery] = useState("");
  const [songDropdownOpen, setSongDropdownOpen] = useState(false);

  // Artist selection state
  const defaultArtistPair = discoveryArtistPairs[0];
  const [anchorArtistName, setAnchorArtistName] = useState<string>(
    () =>
      initialArtist ??
      (liveSong && artistList.some((a) => a.name === liveSong.artist)
        ? liveSong.artist
        : null) ??
      defaultArtistPair?.artistA.name ??
      artistList[0]?.name ??
      ""
  );
  const [selectedArtistMatchName, setSelectedArtistMatchName] = useState<
    string | null
  >(() =>
    initialArtist || liveSong ? null : defaultArtistPair?.artistB.name ?? null
  );
  const [artistQuery, setArtistQuery] = useState("");
  const [artistDropdownOpen, setArtistDropdownOpen] = useState(false);

  useEffect(() => {
    if (initialSong) {
      setFollowLive(false);
      setEntity("songs");
      setAnchorSongId(initialSong.id);
      setSelectedSongMatchId(null);
    }
  }, [initialSong]);

  useEffect(() => {
    if (initialArtist && !initialSong) {
      setFollowLive(false);
      setEntity("artists");
      setAnchorArtistName(initialArtist);
      setSelectedArtistMatchName(null);
    }
  }, [initialArtist, initialSong]);

  // Live auto-sync: update anchor whenever the playing Top 2000 song changes while followLive is active
  useEffect(() => {
    if (!followLive || !liveSong) return;
    setAnchorSongId(liveSong.id);
    setSelectedSongMatchId(null);
    if (artistList.some((a) => a.name === liveSong.artist)) {
      setAnchorArtistName(liveSong.artist);
      setSelectedArtistMatchName(null);
    }
  }, [followLive, liveSong, artistList]);

  const anchorSong = useMemo(
    () => songs.find((s) => s.id === anchorSongId) ?? songs[0],
    [songs, anchorSongId]
  );

  const songSearchResults = useMemo(() => {
    const q = songQuery.trim().toLowerCase();
    if (!q) return [];
    return songs
      .filter(
        (s) =>
          s.appearances >= 6 &&
          (s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q))
      )
      .sort((a, b) => b.totalPoints - a.totalPoints)
      .slice(0, 7);
  }, [songs, songQuery]);

  const songMatches = useMemo(() => {
    if (!anchorSong) return [];
    return findSongMatches(anchorSong, songs, years, {
      mode: matchMode,
      includeSameArtist,
      limit: 25,
    });
  }, [anchorSong, songs, years, matchMode, includeSameArtist]);

  const visibleSongMatches = useMemo(() => songMatches.slice(0, 10), [songMatches]);

  const activeSongMatch = useMemo(() => {
    if (!anchorSong) return null;
    if (selectedSongMatchId !== null) {
      const hit = songMatches.find((m) => m.song.id === selectedSongMatchId);
      if (hit) return hit;
      const target = songs.find((s) => s.id === selectedSongMatchId);
      if (target && target.id !== anchorSong.id) {
        const direct = computeDirectSongMatch(anchorSong, target, years, matchMode);
        if (direct) return direct;
      }
    }
    return songMatches[0] ?? null;
  }, [anchorSong, songMatches, selectedSongMatchId, songs, years, matchMode]);

  const sameArtistHint = useMemo(
    () => (anchorSong ? getSameArtistHint(anchorSong, songs) : null),
    [anchorSong, songs]
  );

  const songChartData = useMemo(() => {
    if (!anchorSong || !activeSongMatch) return [];
    return years.map((year, idx) => ({
      year,
      rankA: anchorSong.ranks[idx],
      rankB: activeSongMatch.song.ranks[idx],
    }));
  }, [anchorSong, activeSongMatch, years]);

  const axisA = useMemo(
    () => getRankYAxisConfig(anchorSong ? anchorSong.ranks : []),
    [anchorSong]
  );
  const axisB = useMemo(
    () => getRankYAxisConfig(activeSongMatch ? activeSongMatch.song.ranks : []),
    [activeSongMatch]
  );
  const axisCombined = useMemo(
    () =>
      getRankYAxisConfig([
        ...(anchorSong ? anchorSong.ranks : []),
        ...(activeSongMatch ? activeSongMatch.song.ranks : []),
      ]),
    [anchorSong, activeSongMatch]
  );

  // Artist comparator data
  const anchorArtist = useMemo(
    () =>
      artistList.find(
        (a) => a.name.toLowerCase() === anchorArtistName.toLowerCase()
      ) ?? artistList[0],
    [artistList, anchorArtistName]
  );

  const artistSearchResults = useMemo(() => {
    const q = artistQuery.trim().toLowerCase();
    if (!q) return [];
    return artistList
      .filter((a) => a.name.toLowerCase().includes(q))
      .slice(0, 7);
  }, [artistList, artistQuery]);

  const artistMatches = useMemo(() => {
    if (!anchorArtist) return [];
    return findArtistMatches(anchorArtist, artistList, years, matchMode, 25);
  }, [anchorArtist, artistList, years, matchMode]);

  const visibleArtistMatches = useMemo(
    () => artistMatches.slice(0, 10),
    [artistMatches]
  );

  const activeArtistMatch = useMemo(() => {
    if (!anchorArtist) return null;
    if (selectedArtistMatchName) {
      const hit = artistMatches.find(
        (m) => m.artist.name === selectedArtistMatchName
      );
      if (hit) return hit;
      const target = artistList.find((a) => a.name === selectedArtistMatchName);
      if (target && target.name !== anchorArtist.name) {
        const direct = computeDirectArtistMatch(anchorArtist, target, years, matchMode);
        if (direct) return direct;
      }
    }
    return artistMatches[0] ?? null;
  }, [anchorArtist, artistMatches, selectedArtistMatchName, artistList, years, matchMode]);

  const artistChartData = useMemo(() => {
    if (!anchorArtist || !activeArtistMatch) return [];
    return years.map((year, idx) => ({
      year,
      valA: anchorArtist.pointsByYear[idx],
      valB: activeArtistMatch.artist.pointsByYear[idx],
    }));
  }, [anchorArtist, activeArtistMatch, years]);

  // Apply optional shuffle rotation to discovery cards so clicking "Hussel" surfaces fresh pairs
  const displayedSongCards = useMemo(() => {
    if (discoverySongPairs.length === 0) return [];
    if (shuffleSeed === 0) return discoverySongPairs.slice(0, visibleCards);
    const rotated = [...discoverySongPairs];
    const offset = (shuffleSeed * 7) % rotated.length;
    const reordered = [...rotated.slice(offset), ...rotated.slice(0, offset)];
    return reordered.slice(0, visibleCards);
  }, [discoverySongPairs, visibleCards, shuffleSeed]);

  const displayedArtistCards = useMemo(() => {
    if (discoveryArtistPairs.length === 0) return [];
    if (shuffleSeed === 0) return discoveryArtistPairs.slice(0, visibleCards);
    const rotated = [...discoveryArtistPairs];
    const offset = (shuffleSeed * 7) % rotated.length;
    const reordered = [...rotated.slice(offset), ...rotated.slice(0, offset)];
    return reordered.slice(0, visibleCards);
  }, [discoveryArtistPairs, visibleCards, shuffleSeed]);

  const totalAvailableCards =
    discoveryTab === "artists"
      ? discoveryArtistPairs.length
      : discoverySongPairs.length;

  const openSongPair = (songA: Song, songB: Song, mode: MatchMode) => {
    setFollowLive(false);
    setEntity("songs");
    setMatchMode(mode);
    setIncludeSameArtist(false);
    setAnchorSongId(songA.id);
    setSelectedSongMatchId(songB.id);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openArtistPair = (nameA: string, nameB: string, mode: MatchMode) => {
    setFollowLive(false);
    setEntity("artists");
    setMatchMode(mode);
    setAnchorArtistName(nameA);
    setSelectedArtistMatchName(nameB);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSurpriseMe = () => {
    setFollowLive(false);
    if (entity === "songs") {
      if (surpriseSongPool.length === 0) return;
      const others = surpriseSongPool.filter((p) => p.songA.id !== anchorSongId);
      const pool = others.length > 0 ? others : surpriseSongPool;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      setMatchMode(pick.mode);
      setIncludeSameArtist(false);
      setAnchorSongId(pick.songA.id);
      setSelectedSongMatchId(pick.songB.id);
    } else {
      if (discoveryArtistPairs.length === 0) return;
      const others = discoveryArtistPairs.filter(
        (p) => p.artistA.name !== anchorArtistName
      );
      const pool = others.length > 0 ? others : discoveryArtistPairs;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      setMatchMode(pick.mode);
      setAnchorArtistName(pick.artistA.name);
      setSelectedArtistMatchName(pick.artistB.name);
    }
  };

  const handleSwapSongs = () => {
    if (!activeSongMatch) return;
    setFollowLive(false);
    const prevAnchor = anchorSongId;
    setAnchorSongId(activeSongMatch.song.id);
    setSelectedSongMatchId(prevAnchor);
  };

  const handleSwapArtists = () => {
    if (!activeArtistMatch) return;
    setFollowLive(false);
    const prevAnchor = anchorArtistName;
    setAnchorArtistName(activeArtistMatch.artist.name);
    setSelectedArtistMatchName(prevAnchor);
  };

  const handleToggleFollowLive = () => {
    if (!liveSong) return;
    const next = !followLive;
    setFollowLive(next);
    if (next) {
      setAnchorSongId(liveSong.id);
      setSelectedSongMatchId(null);
      if (artistList.some((a) => a.name === liveSong.artist)) {
        setAnchorArtistName(liveSong.artist);
        setSelectedArtistMatchName(null);
      }
    }
  };

  const liveRank2026 = liveSong ? liveSong.ranks[years.length - 1] : null;

  return (
    <div ref={topRef} className="space-y-10">
      {/* Clean Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
            Correlaties
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Vergelijk het koersverloop van nummers en artiesten en ontdek welke trends opvallend gelijk of juist tegengesteld lopen.
          </p>
        </div>

        <div className="inline-flex self-start rounded-full border border-[var(--border)] bg-[var(--surface)] p-1 sm:self-auto">
          <button
            onClick={() => setEntity("songs")}
            className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
              entity === "songs"
                ? "bg-[var(--text)] text-[var(--canvas)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text)]"
            }`}
          >
            Nummers
          </button>
          <button
            onClick={() => setEntity("artists")}
            className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
              entity === "artists"
                ? "bg-[var(--text)] text-[var(--canvas)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text)]"
            }`}
          >
            Artiesten
          </button>
        </div>
      </div>

      {/* =====================================================================
          BLOCK 1: CLEAN COMPARATOR (SEARCH + SURPRISE ME + SWAP)
         ===================================================================== */}
      {entity === "songs" && anchorSong && (
        <section className="space-y-4">
          {/* Search Bar + Useful Actions (No random hardcoded songs!) */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px] flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={songQuery}
                onFocus={() => setSongDropdownOpen(true)}
                onBlur={() => setTimeout(() => setSongDropdownOpen(false), 160)}
                onChange={(e) => {
                  setSongQuery(e.target.value);
                  setSongDropdownOpen(true);
                }}
                placeholder="Zoek een nummer om te vergelijken…"
                className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-4 text-xs text-[var(--text)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
              />
              {songDropdownOpen && songSearchResults.length > 0 && (
                <div className="absolute left-0 top-full z-30 mt-1.5 w-full overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-1 shadow-xl">
                  {songSearchResults.map((s) => (
                    <button
                      key={s.id}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setFollowLive(false);
                        setAnchorSongId(s.id);
                        setSelectedSongMatchId(null);
                        setSongQuery("");
                        setSongDropdownOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition hover:bg-[var(--surface-subtle)]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[var(--text)]">
                          {s.title}
                        </div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {s.artist} · {s.releaseYear}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                        piek #{s.bestRank}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {liveSong && (
              <button
                onClick={handleToggleFollowLive}
                title={
                  followLive
                    ? "Volgt automatisch het live Top 2000-nummer (klik om los te koppelen)"
                    : `Spring naar het huidige live nummer: ${liveSong.title}`
                }
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition ${
                  followLive
                    ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text)]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full bg-[var(--accent)] ${
                    followLive ? "animate-pulse" : "opacity-60"
                  }`}
                />
                <span>Volg live</span>
                {!followLive && (
                  <span className="hidden max-w-[140px] truncate text-[var(--text-muted)] tabular-nums sm:inline">
                    · {liveRank2026 ? `#${liveRank2026} ` : ""}
                    {liveSong.title}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={handleSurpriseMe}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
            >
              <Shuffle className="h-3.5 w-3.5 text-[var(--accent)]" />
              Verras me
            </button>

            {activeSongMatch && (
              <button
                onClick={handleSwapSongs}
                title={`Zoek verder vanaf ${activeSongMatch.song.title}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Verder vanaf</span>{" "}
                <span className="max-w-[140px] truncate text-[var(--text)]">
                  {activeSongMatch.song.title}
                </span>
              </button>
            )}
          </div>

          {/* 2-Column Main Workspace */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* LEFT: Clean Dual-Axis Chart */}
            <div className="surface-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
              <div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <button
                        onClick={() => onSelectSong(anchorSong)}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text)] hover:underline"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: COLOR_A }}
                        />
                        <span>{anchorSong.title}</span>
                        <span className="font-normal text-[var(--text-muted)]">
                          {anchorSong.artist}
                        </span>
                      </button>

                      {activeSongMatch && (
                        <button
                          onClick={() => onSelectSong(activeSongMatch.song)}
                          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text)] hover:underline"
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: COLOR_B }}
                          />
                          <span>{activeSongMatch.song.title}</span>
                          <span className="font-normal text-[var(--text-muted)]">
                            {activeSongMatch.song.artist}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => setSharedScale((v) => !v)}
                    className="shrink-0 self-start rounded-full border border-[var(--border)] bg-[var(--canvas)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text)]"
                  >
                    {sharedScale ? "Zelfde schaal" : "Eigen schaal per lijn"}
                  </button>
                </div>

                {activeSongMatch ? (
                  <div className="mt-5 h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={songChartData}
                        margin={{
                          top: 10,
                          right: sharedScale ? 12 : 4,
                          left: 4,
                          bottom: 2,
                        }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="var(--border)"
                        />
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
                          yAxisId="left"
                          reversed
                          domain={sharedScale ? axisCombined.domain : axisA.domain}
                          ticks={sharedScale ? axisCombined.ticks : axisA.ticks}
                          interval={0}
                          tickFormatter={(v) => `#${v}`}
                          tick={{
                            fontSize: 11,
                            fill: sharedScale ? "var(--text-muted)" : COLOR_A,
                          }}
                          tickLine={false}
                          axisLine={false}
                          width={46}
                        />

                        {!sharedScale && (
                          <YAxis
                            yAxisId="right"
                            orientation="right"
                            reversed
                            domain={axisB.domain}
                            ticks={axisB.ticks}
                            interval={0}
                            tickFormatter={(v) => `#${v}`}
                            tick={{ fontSize: 11, fill: COLOR_B }}
                            tickLine={false}
                            axisLine={false}
                            width={46}
                          />
                        )}

                        <Tooltip
                          content={
                            <ChartTooltip
                              valueFormatter={(val, name) => [
                                val !== null && val !== undefined
                                  ? `#${val}`
                                  : "Niet in lijst",
                                name === "rankA"
                                  ? anchorSong.title
                                  : activeSongMatch.song.title,
                              ]}
                            />
                          }
                        />

                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="rankA"
                          stroke={COLOR_A}
                          strokeWidth={2.2}
                          dot={false}
                          activeDot={{ r: 4, strokeWidth: 0 }}
                          connectNulls={false}
                        />
                        <Line
                          yAxisId={sharedScale ? "left" : "right"}
                          type="monotone"
                          dataKey="rankB"
                          stroke={COLOR_B}
                          strokeWidth={2.2}
                          dot={false}
                          activeDot={{ r: 4, strokeWidth: 0 }}
                          connectNulls={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="flex h-72 flex-col items-center justify-center gap-3 text-center text-xs text-[var(--text-muted)]">
                    <p className="max-w-xs">
                      {anchorSong.appearances < 4
                        ? `${anchorSong.title} staat pas ${anchorSong.appearances}× in de Top 2000 — nog te weinig edities voor een betrouwbare trendvergelijking.`
                        : "Geen duidelijke matches gevonden voor dit nummer in deze weergave."}
                    </p>
                    <button
                      onClick={handleSurpriseMe}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--canvas)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] transition hover:border-[var(--border-strong)]"
                    >
                      <Shuffle className="h-3 w-3 text-[var(--accent)]" />
                      Verras me met een ander nummer
                    </button>
                  </div>
                )}
              </div>

              {activeSongMatch && (
                <div className="mt-4 flex flex-col gap-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="font-semibold text-[var(--text)]">
                      {activeSongMatch.matchPct}%{" "}
                      {matchMode === "opposite" ? "spiegelbeeld" : "overeenkomst"}
                    </span>
                    {" · "}
                    {activeSongMatch.keyMoment &&
                    activeSongMatch.keyMoment.rankA !== null &&
                    activeSongMatch.keyMoment.rankB !== null ? (
                      <span className="tabular-nums">
                        Opvallend jaar:{" "}
                        <strong className="font-medium text-[var(--text)]">
                          {activeSongMatch.keyMoment.year}
                        </strong>{" "}
                        (
                        {activeSongMatch.keyMoment.prevRankA !== null
                          ? `#${activeSongMatch.keyMoment.prevRankA} → #${activeSongMatch.keyMoment.rankA}`
                          : `#${activeSongMatch.keyMoment.rankA}`}{" "}
                        en{" "}
                        {activeSongMatch.keyMoment.prevRankB !== null
                          ? `#${activeSongMatch.keyMoment.prevRankB} → #${activeSongMatch.keyMoment.rankB}`
                          : `#${activeSongMatch.keyMoment.rankB}`}
                        )
                      </span>
                    ) : (
                      <span>{activeSongMatch.hint}</span>
                    )}
                  </div>

                  {sameArtistHint && !includeSameArtist && (
                    <button
                      onClick={() => {
                        setIncludeSameArtist(true);
                        setMatchMode("similar");
                      }}
                      className="shrink-0 text-left text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      +{sameArtistHint.syncedCount} andere van {sameArtistHint.artistName} bewegen mee →
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT: Calm Match List */}
            <div className="surface-card flex flex-col overflow-hidden rounded-2xl lg:col-span-5">
              <div className="space-y-3 border-b border-[var(--border)] px-5 py-4">
                <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-xs">
                  {(
                    [
                      { id: "similar", label: "Zelfde verloop" },
                      { id: "opposite", label: "Tegenovergesteld" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        setMatchMode(t.id);
                        setSelectedSongMatchId(null);
                      }}
                      className={`rounded-full px-2.5 py-1 font-medium transition ${
                        matchMode === t.id
                          ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={includeSameArtist}
                    onChange={(e) => setIncludeSameArtist(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
                  />
                  Ook nummers van {anchorSong.artist} tonen
                </label>
              </div>

              <div className="max-h-[380px] divide-y divide-[var(--border)] overflow-y-auto px-3 py-1">
                {visibleSongMatches.map((m) => {
                  const isActive = activeSongMatch?.song.id === m.song.id;
                  return (
                    <button
                      key={m.song.id}
                      onClick={() => setSelectedSongMatchId(m.song.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                        isActive
                          ? "bg-[var(--surface-subtle)]"
                          : "hover:bg-[var(--surface-subtle)]/60"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-[var(--text)]">
                          {m.song.title}
                        </div>
                        <div className="truncate text-xs text-[var(--text-secondary)]">
                          {m.song.artist} · {m.hint}
                        </div>
                      </div>

                      <span className="shrink-0 text-xs font-semibold text-[var(--text)] tabular-nums">
                        {m.matchPct}%
                      </span>
                    </button>
                  );
                })}
                {visibleSongMatches.length === 0 && (
                  <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                    Geen sterke matches in deze categorie. Probeer een ander tabje.
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ARTIST COMPARATOR */}
      {entity === "artists" && anchorArtist && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px] flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={artistQuery}
                onFocus={() => setArtistDropdownOpen(true)}
                onBlur={() => setTimeout(() => setArtistDropdownOpen(false), 160)}
                onChange={(e) => {
                  setArtistQuery(e.target.value);
                  setArtistDropdownOpen(true);
                }}
                placeholder="Zoek een artiest om te vergelijken…"
                className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-4 text-xs text-[var(--text)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
              />
              {artistDropdownOpen && artistSearchResults.length > 0 && (
                <div className="absolute left-0 top-full z-30 mt-1.5 w-full overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-1 shadow-xl">
                  {artistSearchResults.map((a) => (
                    <button
                      key={a.name}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setFollowLive(false);
                        setAnchorArtistName(a.name);
                        setSelectedArtistMatchName(null);
                        setArtistQuery("");
                        setArtistDropdownOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition hover:bg-[var(--surface-subtle)]"
                    >
                      <span className="truncate font-medium text-[var(--text)]">
                        {a.name}
                      </span>
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                        {a.songCount} nummers
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {liveSong && artistList.some((a) => a.name === liveSong.artist) && (
              <button
                onClick={handleToggleFollowLive}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition ${
                  followLive
                    ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text)]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full bg-[var(--accent)] ${
                    followLive ? "animate-pulse" : "opacity-60"
                  }`}
                />
                <span>Volg live</span>
                {!followLive && (
                  <span className="hidden max-w-[140px] truncate text-[var(--text-muted)] sm:inline">
                    · {liveSong.artist}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={handleSurpriseMe}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
            >
              <Shuffle className="h-3.5 w-3.5 text-[var(--accent)]" />
              Verras me
            </button>

            {activeArtistMatch && (
              <button
                onClick={handleSwapArtists}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Verder vanaf</span>{" "}
                <span className="max-w-[140px] truncate text-[var(--text)]">
                  {activeArtistMatch.artist.name}
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="surface-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => onSelectArtist(anchorArtist.name)}
                      className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text)] hover:underline"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: COLOR_A }}
                      />
                      {anchorArtist.name}
                    </button>
                    {activeArtistMatch && (
                      <button
                        onClick={() => onSelectArtist(activeArtistMatch.artist.name)}
                        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text)] hover:underline"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: COLOR_B }}
                        />
                        {activeArtistMatch.artist.name}
                      </button>
                    )}
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Top 2000-punten per jaar
                  </span>
                </div>

                {activeArtistMatch && (
                  <div className="mt-5 h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={artistChartData}
                        margin={{ top: 10, right: 4, left: 0, bottom: 2 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="var(--border)"
                        />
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
                          yAxisId="left"
                          tick={{ fontSize: 11, fill: COLOR_A }}
                          tickLine={false}
                          axisLine={false}
                          width={42}
                          tickFormatter={(v) =>
                            v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                          }
                        />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          tick={{ fontSize: 11, fill: COLOR_B }}
                          tickLine={false}
                          axisLine={false}
                          width={42}
                          tickFormatter={(v) =>
                            v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)
                          }
                        />
                        <Tooltip
                          content={
                            <ChartTooltip
                              valueFormatter={(val, name) => [
                                `${Number(val ?? 0).toLocaleString("nl-NL")} punten`,
                                name === "valA"
                                  ? anchorArtist.name
                                  : activeArtistMatch.artist.name,
                              ]}
                            />
                          }
                        />
                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="valA"
                          stroke={COLOR_A}
                          strokeWidth={2.2}
                          dot={false}
                          activeDot={{ r: 4, strokeWidth: 0 }}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="valB"
                          stroke={COLOR_B}
                          strokeWidth={2.2}
                          dot={false}
                          activeDot={{ r: 4, strokeWidth: 0 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {activeArtistMatch && (
                <div className="mt-4 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text)]">
                    {activeArtistMatch.matchPct}%{" "}
                    {matchMode === "opposite" ? "spiegelbeeld" : "overeenkomst"}
                  </span>
                  {activeArtistMatch.peakYear && (
                    <span>
                      {" "}
                      · Meest opvallende gezamenlijke jaar:{" "}
                      <strong className="font-medium text-[var(--text)]">
                        {activeArtistMatch.peakYear}
                      </strong>
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="surface-card flex flex-col overflow-hidden rounded-2xl lg:col-span-5">
              <div className="border-b border-[var(--border)] px-5 py-4">
                <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--canvas)] p-0.5 text-xs">
                  {(
                    [
                      { id: "similar", label: "Zelfde verloop" },
                      { id: "opposite", label: "Tegenovergesteld" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        setMatchMode(t.id);
                        setSelectedArtistMatchName(null);
                      }}
                      className={`rounded-full px-2.5 py-1 font-medium transition ${
                        matchMode === t.id
                          ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                          : "text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-[380px] divide-y divide-[var(--border)] overflow-y-auto px-3 py-1">
                {visibleArtistMatches.map((m) => {
                  const isActive =
                    activeArtistMatch?.artist.name === m.artist.name;
                  return (
                    <button
                      key={m.artist.name}
                      onClick={() => setSelectedArtistMatchName(m.artist.name)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left transition ${
                        isActive
                          ? "bg-[var(--surface-subtle)]"
                          : "hover:bg-[var(--surface-subtle)]/60"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-[var(--text)]">
                          {m.artist.name}
                        </div>
                        <div className="truncate text-xs text-[var(--text-secondary)]">
                          {countryNames[m.artist.country] || m.artist.country} ·{" "}
                          {m.artist.songCount} nummers
                          {m.peakYear ? ` · piek ${m.peakYear}` : ""}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-[var(--text)] tabular-nums">
                        {m.matchPct}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          BLOCK 2: RICH VISUAL DISCOVERY GRID (3x3 + TOON MEER + SCOPE FILTER)
         ===================================================================== */}
      <section className="space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[var(--text)]">
              Ontdek opvallende correlaties
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Blader door sterke verbanden in het archief. Klik op een kaart om het koppel groot bovenin te onderzoeken.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Category Tabs */}
            <div className="inline-flex flex-wrap rounded-full border border-[var(--border)] bg-[var(--surface)] p-1 text-xs">
              {(
                [
                  { id: "rising", label: "Samen omhoog" },
                  { id: "peaks", label: "Zelfde piekjaren" },
                  { id: "opposites", label: "Tegenpolen" },
                  { id: "falling", label: "Samen omlaag" },
                  { id: "artists", label: "Artiesten" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setDiscoveryTab(tab.id);
                    setVisibleCards(PAGE_STEP);
                    setShuffleSeed(0);
                  }}
                  className={`rounded-full px-3 py-1 font-medium transition ${
                    discoveryTab === tab.id
                      ? "bg-[var(--text)] text-[var(--canvas)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Clean Scope Filter */}
            <select
              value={discoveryScope}
              onChange={(e) => {
                setDiscoveryScope(e.target.value as DiscoveryScope);
                setVisibleCards(PAGE_STEP);
                setShuffleSeed(0);
              }}
              aria-label="Bereik van nummers"
              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] outline-none"
            >
              <option value="top250">Bekend (Top 250)</option>
              <option value="top500">Top 500</option>
              <option value="all">Hele lijst</option>
              <option value="nl">Alleen Nederlands</option>
            </select>

            {/* Shuffle cards button */}
            <button
              onClick={() => setShuffleSeed((s) => s + 1)}
              title="Toon andere koppels uit deze categorie"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
            >
              <Shuffle className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {discoveryTab !== "artists" ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {displayedSongCards.map((pair) => (
              <button
                key={`${pair.songA.id}-${pair.songB.id}`}
                onClick={() => openSongPair(pair.songA, pair.songB, pair.mode)}
                className="surface-card group flex flex-col justify-between gap-4 rounded-2xl p-5 text-left transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: COLOR_A }}
                      />
                      <span className="truncate text-sm font-medium text-[var(--text)]">
                        {pair.songA.title}
                      </span>
                    </div>
                    <p className="truncate pl-4 text-xs text-[var(--text-muted)]">
                      {pair.songA.artist}
                    </p>

                    <div className="flex items-center gap-2 pt-0.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: COLOR_B }}
                      />
                      <span className="truncate text-sm font-medium text-[var(--text)]">
                        {pair.songB.title}
                      </span>
                    </div>
                    <p className="truncate pl-4 text-xs text-[var(--text-muted)]">
                      {pair.songB.artist}
                    </p>
                  </div>

                  <span className="shrink-0 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] tabular-nums">
                    {pair.matchPct}%
                  </span>
                </div>

                <div className="flex items-end justify-between gap-3 border-t border-[var(--border)] pt-3">
                  <span className="text-xs text-[var(--text-secondary)]">
                    {pair.hint}
                  </span>
                  <DuoSparkline
                    seriesA={pair.songA.ranks}
                    seriesB={pair.songB.ranks}
                    isRank
                  />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {displayedArtistCards.map((pair) => (
              <button
                key={`${pair.artistA.name}-${pair.artistB.name}`}
                onClick={() =>
                  openArtistPair(pair.artistA.name, pair.artistB.name, pair.mode)
                }
                className="surface-card group flex flex-col justify-between gap-4 rounded-2xl p-5 text-left transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: COLOR_A }}
                      />
                      <span className="truncate text-sm font-semibold text-[var(--text)]">
                        {pair.artistA.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: COLOR_B }}
                      />
                      <span className="truncate text-sm font-semibold text-[var(--text)]">
                        {pair.artistB.name}
                      </span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] tabular-nums">
                    {pair.matchPct}%
                  </span>
                </div>

                <div className="flex items-end justify-between gap-3 border-t border-[var(--border)] pt-3">
                  <span className="text-xs text-[var(--text-secondary)]">
                    {pair.hint}
                  </span>
                  <DuoSparkline
                    seriesA={pair.artistA.pointsByYear}
                    seriesB={pair.artistB.pointsByYear}
                    isRank={false}
                  />
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Load more button */}
        {visibleCards < totalAvailableCards && (
          <div className="flex justify-center pt-1">
            <button
              onClick={() => setVisibleCards((n) => n + PAGE_STEP)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
            >
              Toon meer ({Math.min(PAGE_STEP, totalAvailableCards - visibleCards)} erbij)
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
