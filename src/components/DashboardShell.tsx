"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { ChevronLeft, ChevronRight, Moon, Pause, Play, Search, Sun } from "lucide-react";
import type { LiveApiResponse, RawDataset, Song, TabId } from "@/lib/types";
import { hydrateSongs } from "@/lib/analytics";
import {
  buildFinaleSimulationData,
  buildPostMidnightSimulationData,
  isTop2000Finished,
  NYE_DISMISSED_STORAGE_KEY,
} from "@/lib/newYearTrigger";
import { useLiveTop2000 } from "@/hooks/useLiveTop2000";
import { useInstantRadio } from "@/hooks/useInstantRadio";
import { LiveView } from "@/components/views/LiveView";
import { OverzichtView } from "@/components/views/OverzichtView";
import { EditieView } from "@/components/views/EditieView";
import { ArtiestenView } from "@/components/views/ArtiestenView";
import { TrendsView } from "@/components/views/TrendsView";
import { CorrelatiesView } from "@/components/views/CorrelatiesView";
import { DnaView } from "@/components/views/DnaView";
import { SearchModal } from "@/components/SearchModal";
import { DetailModal } from "@/components/DetailModal";
import { SongModal } from "@/components/SongModal";
import { ArtistModal } from "@/components/ArtistModal";
import { NewYearOverlay } from "@/components/NewYearOverlay";
import {
  NewYearDevControls,
  type DevNyeSimMode,
} from "@/components/NewYearDevControls";

type DetailEntry =
  | { type: "song"; song: Song }
  | { type: "artist"; artistName: string };

const TABS: { id: TabId; label: string; isLive?: boolean }[] = [
  { id: "live", label: "Nu Live", isLive: true },
  { id: "overzicht", label: "Overzicht" },
  { id: "editie", label: "De Lijst" },
  { id: "artiesten", label: "Artiesten" },
  { id: "trends", label: "Trends" },
  { id: "correlaties", label: "Correlaties" },
  { id: "dna", label: "DNA & Herkomst" },
];

export function DashboardShell() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [dataset, setDataset] = useState<RawDataset | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>("live");
  const [selectedYearIndex, setSelectedYearIndex] = useState<number>(27);
  const [includeCollabs, setIncludeCollabs] = useState<boolean>(true);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  const [detailStack, setDetailStack] = useState<DetailEntry[]>([]);
  const [comparedIds, setComparedIds] = useState<number[]>([]);
  const [correlateSong, setCorrelateSong] = useState<Song | null>(null);
  const [correlateArtist, setCorrelateArtist] = useState<string | null>(null);

  const openSongDetail = useCallback((song: Song) => {
    setDetailStack([{ type: "song", song }]);
  }, []);

  const openArtistDetail = useCallback((artistName: string) => {
    setDetailStack([{ type: "artist", artistName }]);
  }, []);

  const pushSongDetail = useCallback((song: Song) => {
    setDetailStack((prev) => {
      const previous = prev[prev.length - 2];
      if (previous?.type === "song" && previous.song.id === song.id) {
        return prev.slice(0, -1);
      }
      const current = prev[prev.length - 1];
      if (current?.type === "song" && current.song.id === song.id) {
        return prev;
      }
      return [...prev, { type: "song", song }];
    });
  }, []);

  const pushArtistDetail = useCallback((artistName: string) => {
    setDetailStack((prev) => {
      const previous = prev[prev.length - 2];
      if (previous?.type === "artist" && previous.artistName === artistName) {
        return prev.slice(0, -1);
      }
      const current = prev[prev.length - 1];
      if (current?.type === "artist" && current.artistName === artistName) {
        return prev;
      }
      return [...prev, { type: "artist", artistName }];
    });
  }, []);

  const popDetail = useCallback(() => {
    setDetailStack((prev) => prev.slice(0, -1));
  }, []);

  const closeDetail = useCallback(() => {
    setDetailStack([]);
  }, []);

  const [playerDelayMs, setPlayerDelayMs] = useState<number | null>(null);
  const [simulatedLiveData, setSimulatedLiveData] = useState<LiveApiResponse | null>(null);
  const [devSimMode, setDevSimMode] = useState<DevNyeSimMode>("off");
  const [nyeOpen, setNyeOpen] = useState(false);
  const [nyeDismissed, setNyeDismissed] = useState(false);
  const devQueryHandledRef = useRef(false);

  // Live Top 2000 feed with adaptive turbo-polling + timeline-accurate Stream/FM sync
  const live = useLiveTop2000({ playerDelayMs, simulatedData: simulatedLiveData });
  const refreshLive = live.refresh;

  // Pre-fetch fresh API data whenever Icecast inline ICY StreamTitle changes;
  // useLiveTop2000 holds the UI transition until effectiveNowMs reaches the track's startTime.
  const handleStreamTitleChange = useCallback(() => {
    void refreshLive(true);
    // Short burst follow-ups because NPO's REST track feed publishes ~3-6s after Icecast ICY
    setTimeout(() => void refreshLive(true), 3000);
    setTimeout(() => void refreshLive(true), 6500);
  }, [refreshLive]);

  const {
    audioState,
    isMuted,
    volume,
    togglePlay: handleTogglePlay,
    toggleMute: handleToggleMute,
    setVolume: handleSetVolume,
  } = useInstantRadio({
    streamUrl: live.data?.streamUrl || "https://icecast.omroep.nl/radio2-bb-mp3",
    onStreamTitleChange: handleStreamTitleChange,
    onPlaybackDelayChange: setPlayerDelayMs,
  });

  useEffect(() => {
    setMounted(true);
    try {
      if (window.localStorage.getItem(NYE_DISMISSED_STORAGE_KEY) === "1") {
        setNyeDismissed(true);
      }
    } catch {
      // Storage unavailable
    }
  }, []);

  // Live browser tab title
  const liveTrack = live.data?.current;
  useEffect(() => {
    if (liveTrack && (activeTab === "live" || audioState === "playing")) {
      const rankPrefix = liveTrack.rank ? `#${liveTrack.rank} ` : "";
      document.title = `${rankPrefix}${liveTrack.title} — ${liveTrack.artist} · Top 2000 Live`;
    } else {
      document.title = "Top 2000 Archief (1999–2026)";
    }
  }, [liveTrack, activeTab, audioState]);

  // OS / Keyboard Media Session API integration
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    if (liveTrack) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: liveTrack.rank ? `#${liveTrack.rank} ${liveTrack.title}` : liveTrack.title,
        artist: liveTrack.artist,
        album: live.data?.broadcast?.presenters
          ? `NPO Radio 2 Top 2000 · ${live.data.broadcast.presenters}`
          : "NPO Radio 2 Top 2000",
        artwork: liveTrack.imageUrl
          ? [{ src: liveTrack.imageUrl, sizes: "400x400", type: "image/jpeg" }]
          : [],
      });
    }
    navigator.mediaSession.playbackState =
      audioState === "playing" ? "playing" : "paused";

    try {
      navigator.mediaSession.setActionHandler("play", () => {
        if (audioState !== "playing") handleTogglePlay();
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        if (audioState === "playing") handleTogglePlay();
      });
    } catch {
      // Some browsers restrict certain action handlers
    }
  }, [liveTrack, live.data?.broadcast?.presenters, audioState, handleTogglePlay]);

  useEffect(() => {
    let cancelled = false;
    fetch("/data/top2000.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<RawDataset>;
      })
      .then((data) => {
        if (cancelled) return;
        setDataset(data);
        setSelectedYearIndex(data.meta.years.length - 1);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Kon dataset niet laden");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const songs = useMemo(() => (dataset ? hydrateSongs(dataset) : []), [dataset]);
  const latestYearIndex = dataset ? dataset.meta.years.length - 1 : 27;

  const numberOneSong = useMemo(
    () => songs.find((s) => s.ranks[latestYearIndex] === 1) ?? null,
    [songs, latestYearIndex]
  );

  const top2000Finished = useMemo(
    () =>
      isTop2000Finished({
        liveData: live.data,
        liveLoading: live.loading,
        effectiveNowMs: live.effectiveNowMs,
        numberOneSong,
        isDevSimulation: devSimMode !== "off",
      }),
    [live.data, live.loading, live.effectiveNowMs, numberOneSong, devSimMode]
  );

  // Auto-open Happy New Year overlay once the final song (#1) finishes
  useEffect(() => {
    if (top2000Finished && !nyeDismissed && !nyeOpen) {
      setNyeOpen(true);
    }
  }, [top2000Finished, nyeDismissed, nyeOpen]);

  const handleCloseNye = useCallback(() => {
    setNyeOpen(false);
    if (top2000Finished) {
      setNyeDismissed(true);
      if (devSimMode === "off") {
        try {
          window.localStorage.setItem(NYE_DISMISSED_STORAGE_KEY, "1");
        } catch {
          // Ignore storage errors
        }
      }
    }
  }, [top2000Finished, devSimMode]);

  const handleReplayNye = useCallback(() => {
    setNyeOpen(true);
  }, []);

  const handleDevSimulateFinale = useCallback(() => {
    if (process.env.NODE_ENV !== "development") return;
    setNyeDismissed(false);
    setNyeOpen(false);
    setActiveTab("live");
    setDevSimMode("finale");
    setSimulatedLiveData(
      buildFinaleSimulationData(live.effectiveNowMs, songs, latestYearIndex, 10)
    );
  }, [live.effectiveNowMs, songs, latestYearIndex]);

  const handleDevSimulatePostMidnight = useCallback(() => {
    if (process.env.NODE_ENV !== "development") return;
    setNyeDismissed(false);
    setActiveTab("live");
    setDevSimMode("post-midnight");
    setSimulatedLiveData(
      buildPostMidnightSimulationData(live.effectiveNowMs, songs, latestYearIndex)
    );
  }, [live.effectiveNowMs, songs, latestYearIndex]);

  const handleDevOpenNow = useCallback(() => {
    if (process.env.NODE_ENV !== "development") return;
    setNyeOpen(true);
  }, []);

  const handleDevReset = useCallback(() => {
    if (process.env.NODE_ENV !== "development") return;
    setSimulatedLiveData(null);
    setDevSimMode("off");
    setNyeOpen(false);
    setNyeDismissed(false);
    try {
      window.localStorage.removeItem(NYE_DISMISSED_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    void refreshLive(true);
  }, [refreshLive]);

  // Dev-only URL triggers (?devNye=now or ?devNye=finale)
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    if (devQueryHandledRef.current || songs.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const devNye = params.get("devNye");
    if (!devNye) return;
    devQueryHandledRef.current = true;

    if (devNye === "now") {
      setNyeOpen(true);
    } else if (devNye === "finale") {
      setNyeDismissed(false);
      setNyeOpen(false);
      setActiveTab("live");
      setDevSimMode("finale");
      setSimulatedLiveData(
        buildFinaleSimulationData(live.effectiveNowMs, songs, latestYearIndex, 10)
      );
    }
  }, [songs, latestYearIndex, live.effectiveNowMs]);

  // Match the currently playing Top 2000 track (or last ranked track during news/jingles) to a Song
  const liveMatchedSong = useMemo(() => {
    if (songs.length === 0) return null;
    const yearIdx = dataset ? dataset.meta.years.length - 1 : 27;
    const candidate =
      live.data?.current?.rank
        ? live.data.current
        : (live.data?.history || []).find((t) => t.rank !== null) || live.data?.current || null;
    if (!candidate) return null;

    if (candidate.rank) {
      const byRank = songs.find((s) => s.ranks[yearIdx] === candidate.rank);
      if (byRank) return byRank;
    }

    const norm = (str: string) =>
      str
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\([^)]*\)/g, " ")
        .replace(/\b(en|and)\b/g, "&")
        .replace(/[^a-z0-9&]+/g, " ")
        .trim();

    const tNorm = norm(candidate.title);
    const aNorm = norm(candidate.artist);
    return (
      songs.find((s) => {
        if (s.ranks[yearIdx] === null) return false;
        const st = norm(s.title);
        const sa = norm(s.artist);
        return st === tNorm && (sa === aNorm || sa.includes(aNorm) || aNorm.includes(sa));
      }) || null
    );
  }, [songs, dataset, live.data?.current, live.data?.history]);

  useEffect(() => {
    if (songs.length === 0 || comparedIds.length > 0) return;
    const defaults = [
      songs.find((s) => s.title.toLowerCase() === "bohemian rhapsody"),
      songs.find((s) => s.title.toLowerCase() === "roller coaster"),
      songs.find((s) => s.title.toLowerCase() === "fix you"),
      songs.find((s) => s.title.toLowerCase() === "piano man"),
    ].filter((s): s is Song => Boolean(s));
    if (defaults.length > 0) {
      setComparedIds(defaults.map((s) => s.id));
    }
  }, [songs, comparedIds.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const comparedSongs = useMemo(() => {
    const map = new Map(songs.map((s) => [s.id, s]));
    return comparedIds.map((id) => map.get(id)).filter((s): s is Song => Boolean(s));
  }, [songs, comparedIds]);

  const handleToggleCompare = (song: Song) => {
    setComparedIds((prev) => {
      if (prev.includes(song.id)) return prev.filter((id) => id !== song.id);
      if (prev.length >= 5) return prev;
      return [...prev, song.id];
    });
  };

  const handleCompareFromModal = (song: Song) => {
    setComparedIds((prev) => {
      if (prev.includes(song.id)) return prev;
      if (prev.length >= 5) return [...prev.slice(1), song.id];
      return [...prev, song.id];
    });
    closeDetail();
    setActiveTab("trends");
  };

  const handleCorrelateSongFromModal = (song: Song) => {
    setCorrelateSong(song);
    setCorrelateArtist(null);
    closeDetail();
    setActiveTab("correlaties");
  };

  const handleCorrelateArtistFromModal = (artist: string) => {
    setCorrelateSong(null);
    setCorrelateArtist(artist);
    closeDetail();
    setActiveTab("correlaties");
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="surface-card max-w-md rounded-2xl p-6 text-center">
          <p className="text-sm font-semibold text-[var(--text)]">
            Fout bij laden van Top 2000 data
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{error}</p>
        </div>
      </div>
    );
  }

  if (!dataset) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
        <p className="text-xs font-medium text-[var(--text-muted)]">
          Top 2000 archief laden…
        </p>
      </div>
    );
  }

  const { years, countryNames } = dataset.meta;
  const currentYear = years[selectedYearIndex];
  const currentDetail = detailStack[detailStack.length - 1] ?? null;
  const previousDetail =
    detailStack.length > 1 ? detailStack[detailStack.length - 2] : null;
  const detailBackLabel = previousDetail
    ? previousDetail.type === "song"
      ? previousDetail.song.title
      : previousDetail.artistName
    : null;

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--text)] transition-colors">
      {/* Minimalist Editorial Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--canvas)]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          {/* Clean typographic wordmark */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveTab("live")}
              className="flex items-baseline gap-2.5 text-left"
            >
              <span className="text-[15px] font-semibold tracking-tight text-[var(--text)]">
                Top 2000
              </span>
              <span className="hidden text-xs font-medium text-[var(--text-muted)] sm:inline">
                Archief 1999–2026
              </span>
            </button>

            {/* Compact Live Pill + quick play/pause when browsing other tabs */}
            {activeTab !== "live" && liveTrack && (
              <div className="hidden items-center overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface)] lg:inline-flex">
                <button
                  onClick={handleTogglePlay}
                  className="flex h-7 w-7 items-center justify-center text-[var(--text-secondary)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                  aria-label={audioState === "playing" ? "Pauzeer live radio" : "Start live radio"}
                >
                  {audioState === "playing" ? (
                    <Pause className="h-3 w-3 fill-current text-[var(--accent)]" />
                  ) : (
                    <Play className="h-3 w-3 fill-current" />
                  )}
                </button>
                <button
                  onClick={() => setActiveTab("live")}
                  className="flex items-center gap-2 border-l border-[var(--border)] py-1 pl-2.5 pr-3 text-xs text-[var(--text-secondary)] transition hover:text-[var(--text)]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                  <span className="max-w-[200px] truncate tabular-nums">
                    {liveTrack.rank ? `#${liveTrack.rank} ` : ""}
                    {liveTrack.title}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2">
            {/* Search button */}
            <button
              onClick={() => setSearchOpen(true)}
              className="flex h-8 items-center gap-2.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
            >
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span className="hidden md:inline">Zoek nummer of artiest…</span>
              <span className="hidden rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] sm:inline">
                Ctrl K
              </span>
            </button>

            {/* Year stepper (shown on archive tabs) */}
            {activeTab !== "live" && (
              <div className="flex h-8 items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-1">
                <button
                  onClick={() => setSelectedYearIndex((i) => Math.max(0, i - 1))}
                  disabled={selectedYearIndex === 0}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] disabled:opacity-30"
                  aria-label="Vorig jaar"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <select
                  value={selectedYearIndex}
                  onChange={(e) => setSelectedYearIndex(Number(e.target.value))}
                  aria-label="Kies editie"
                  className="cursor-pointer bg-transparent px-1.5 text-xs font-semibold text-[var(--text)] tabular-nums focus:outline-none"
                >
                  {years.map((y, idx) => (
                    <option
                      key={y}
                      value={idx}
                      className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      {y}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() =>
                    setSelectedYearIndex((i) => Math.min(years.length - 1, i + 1))
                  }
                  disabled={selectedYearIndex === years.length - 1}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] disabled:opacity-30"
                  aria-label="Volgend jaar"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Theme toggle */}
            <button
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
              aria-label="Wissel licht/donker thema"
            >
              {mounted && resolvedTheme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Clean text navigation */}
        <div className="no-scrollbar mx-auto max-w-7xl overflow-x-auto overflow-y-hidden px-5 sm:px-8">
          <nav className="flex gap-6" aria-label="Dashboard secties">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex shrink-0 items-center gap-1.5 py-2.5 text-[13px] font-medium transition-colors ${
                    active
                      ? "text-[var(--text)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                  }`}
                >
                  {tab.isLive && !active && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                  )}
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--accent)]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        {activeTab === "live" && (
          <LiveView
            songs={songs}
            years={years}
            countryNames={countryNames}
            liveData={live.data}
            liveLoading={live.loading}
            syncMode={live.syncMode}
            onSetSyncMode={live.setSyncMode}
            streamOffsetSec={live.streamOffsetSec}
            effectiveNowMs={live.effectiveNowMs}
            progressPct={live.progressPct}
            elapsedSec={live.elapsedSec}
            totalSec={live.totalSec}
            remainingSec={live.remainingSec}
            isBetweenTracks={live.isBetweenTracks}
            betweenReason={live.betweenReason}
            justChanged={live.justChanged}
            onRefresh={() => live.refresh(true)}
            audioState={audioState}
            isMuted={isMuted}
            volume={volume}
            onTogglePlay={handleTogglePlay}
            onToggleMute={handleToggleMute}
            onSetVolume={handleSetVolume}
            onSelectSong={openSongDetail}
            onSelectArtist={openArtistDetail}
            isTop2000Finished={top2000Finished}
            onReplayNewYear={handleReplayNye}
          />
        )}

        {activeTab === "overzicht" && (
          <OverzichtView
            songs={songs}
            years={years}
            selectedYearIndex={selectedYearIndex}
            includeCollabs={includeCollabs}
            onSelectSong={openSongDetail}
            onSelectArtist={openArtistDetail}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === "editie" && (
          <EditieView
            songs={songs}
            years={years}
            selectedYearIndex={selectedYearIndex}
            countryNames={countryNames}
            onSelectSong={openSongDetail}
            onSelectArtist={openArtistDetail}
          />
        )}

        {activeTab === "artiesten" && (
          <ArtiestenView
            songs={songs}
            years={years}
            selectedYearIndex={selectedYearIndex}
            countryNames={countryNames}
            includeCollabs={includeCollabs}
            onToggleCollabs={setIncludeCollabs}
            onSelectArtist={openArtistDetail}
          />
        )}

        {activeTab === "trends" && (
          <TrendsView
            songs={songs}
            years={years}
            selectedYearIndex={selectedYearIndex}
            comparedSongs={comparedSongs}
            onToggleCompare={handleToggleCompare}
            onSelectSong={openSongDetail}
            onSelectArtist={openArtistDetail}
          />
        )}

        {activeTab === "correlaties" && (
          <CorrelatiesView
            songs={songs}
            years={years}
            selectedYearIndex={selectedYearIndex}
            countryNames={countryNames}
            includeCollabs={includeCollabs}
            liveSong={liveMatchedSong}
            initialSong={correlateSong}
            initialArtist={correlateArtist}
            onSelectSong={openSongDetail}
            onSelectArtist={openArtistDetail}
          />
        )}

        {activeTab === "dna" && (
          <DnaView
            songs={songs}
            years={years}
            selectedYearIndex={selectedYearIndex}
            countryNames={countryNames}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="mt-12 border-t border-[var(--border)] py-6 text-center text-xs text-[var(--text-muted)]">
        Top 2000 Archief · Editie {currentYear} · 28 edities (1999–2026) · 5.003 unieke nummers
      </footer>

      {/* Centered Song & Artist Detail Modal */}
      <DetailModal
        open={currentDetail !== null}
        onClose={closeDetail}
        onBack={previousDetail ? popDetail : undefined}
        disableKeyShortcuts={searchOpen || nyeOpen}
        labelledBy="detail-modal-title"
      >
        {currentDetail?.type === "song" ? (
          <SongModal
            key={`song-${currentDetail.song.id}`}
            song={currentDetail.song}
            years={years}
            countryNames={countryNames}
            backLabel={detailBackLabel}
            onBack={previousDetail ? popDetail : undefined}
            onClose={closeDetail}
            onSelectArtist={pushArtistDetail}
            onCompareSong={handleCompareFromModal}
            onCorrelateSong={handleCorrelateSongFromModal}
          />
        ) : currentDetail?.type === "artist" ? (
          <ArtistModal
            key={`artist-${currentDetail.artistName}`}
            artistName={currentDetail.artistName}
            songs={songs}
            years={years}
            countryNames={countryNames}
            includeCollabs={includeCollabs}
            backLabel={detailBackLabel}
            onBack={previousDetail ? popDetail : undefined}
            onClose={closeDetail}
            onSelectSong={pushSongDetail}
            onCorrelateArtist={handleCorrelateArtistFromModal}
          />
        ) : null}
      </DetailModal>

      {/* Global Search Modal */}
      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        songs={songs}
        onSelectSong={(s) => {
          setSearchOpen(false);
          openSongDetail(s);
        }}
        onSelectArtist={(a) => {
          setSearchOpen(false);
          openArtistDetail(a);
        }}
      />
      {/* Animated Happy New Year Overlay (Red-Green-Black Fireworks) */}
      <NewYearOverlay open={nyeOpen} onClose={handleCloseNye} />

      {/* Dev-only testing controls (never rendered in production) */}
      {process.env.NODE_ENV === "development" && (
        <NewYearDevControls
          simMode={devSimMode}
          nyeDismissed={nyeDismissed}
          onSimulateFinale={handleDevSimulateFinale}
          onOpenNow={handleDevOpenNow}
          onSimulatePostMidnight={handleDevSimulatePostMidnight}
          onReset={handleDevReset}
        />
      )}
    </div>
  );
}
