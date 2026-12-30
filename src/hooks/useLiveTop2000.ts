"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveApiResponse, LiveSyncMode, LiveTrackItem } from "@/lib/types";

const NORMAL_POLL_MS = 5_000;
const TRANSITION_POLL_MS = 2_000;
const PRE_END_WINDOW_MS = 28_000;

const DEFAULT_STREAM_OFFSET_MS = 26_000;
const MIN_STREAM_OFFSET_MS = 10_000;
const MAX_STREAM_OFFSET_MS = 38_000;

const SYNC_MODE_STORAGE_KEY = "top2000-live-sync-mode";
const OFFSET_STORAGE_KEY = "top2000-live-stream-offset-ms";

export type BetweenTracksReason = "none" | "dj" | "news";

/** Parse NPO local Dutch timestamp (e.g. "2026-12-29T14:47:36") into epoch ms (CET = +01:00 in December) */
export function parseDutchTimeMs(ts: string): number | null {
  if (!ts) return null;
  const normalized = ts.includes("+") || ts.endsWith("Z") ? ts : `${ts}+01:00`;
  const ms = Date.parse(normalized);
  return Number.isNaN(ms) ? null : ms;
}

export function formatClockHHMM(ts: string): string {
  const m = ts.match(/T(\d{2}:\d{2})/);
  return m ? m[1] : "";
}

export function getTrackStableKey(track: LiveTrackItem | null): string | null {
  if (!track) return null;
  if (track.rank) return `rank:${track.rank}`;
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return `txt:${norm(track.artist)}|${norm(track.title)}`;
}

function getDutchMinute(epochMs: number): number {
  const d = new Date(epochMs + 3_600_000); // CET (+01:00)
  return d.getUTCMinutes();
}

export function useLiveTop2000() {
  const [data, setData] = useState<LiveApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [lastUpdatedMs, setLastUpdatedMs] = useState<number | null>(null);
  const [justChanged, setJustChanged] = useState(false);

  const [syncMode, setSyncModeState] = useState<LiveSyncMode>("stream");
  const [streamOffsetMs, setStreamOffsetMs] = useState<number>(DEFAULT_STREAM_OFFSET_MS);

  const clockOffsetRef = useRef(0);
  const streamOffsetRef = useRef(DEFAULT_STREAM_OFFSET_MS);
  const lastTrackKeyRef = useRef<string | null>(null);
  const lastPollOkMsRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const currentEndMsRef = useRef<number | null>(null);

  // Restore saved sync mode & calibrated stream offset on mount
  useEffect(() => {
    try {
      const savedMode = window.localStorage.getItem(SYNC_MODE_STORAGE_KEY);
      if (savedMode === "stream" || savedMode === "fm") {
        setSyncModeState(savedMode);
      }
      const savedOffset = Number(window.sessionStorage.getItem(OFFSET_STORAGE_KEY));
      if (
        !Number.isNaN(savedOffset) &&
        savedOffset >= MIN_STREAM_OFFSET_MS &&
        savedOffset <= MAX_STREAM_OFFSET_MS
      ) {
        streamOffsetRef.current = savedOffset;
        setStreamOffsetMs(savedOffset);
      }
    } catch {
      // Storage unavailable
    }
  }, []);

  const setSyncMode = useCallback((mode: LiveSyncMode) => {
    setSyncModeState(mode);
    try {
      window.localStorage.setItem(SYNC_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const updateStreamOffset = useCallback((nextOffsetMs: number) => {
    const clamped = Math.max(
      MIN_STREAM_OFFSET_MS,
      Math.min(MAX_STREAM_OFFSET_MS, Math.round(nextOffsetMs))
    );
    streamOffsetRef.current = clamped;
    setStreamOffsetMs(clamped);
    try {
      window.sessionStorage.setItem(OFFSET_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const refresh = useCallback(
    async (forceFresh = false) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      try {
        const url = forceFresh ? `/api/live?fresh=1&t=${Date.now()}` : "/api/live";
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as LiveApiResponse;

        const clientNow = Date.now();
        if (json.serverNowMs) {
          clockOffsetRef.current = json.serverNowMs - clientNow;
        }
        const correctedNow = clientNow + clockOffsetRef.current;

        const nextKey = getTrackStableKey(json.current);
        const startMs = json.current ? parseDutchTimeMs(json.current.startTime) : null;
        const isLiveTransition =
          Boolean(nextKey) &&
          Boolean(lastTrackKeyRef.current) &&
          nextKey !== lastTrackKeyRef.current;

        if (isLiveTransition) {
          setJustChanged(true);
          setTimeout(() => setJustChanged(false), 3000);

          // Auto-calibrate stream/feed lag when we actively polled across the transition
          const wasActivelyPolling =
            lastPollOkMsRef.current !== null && clientNow - lastPollOkMsRef.current < 12_000;
          if (wasActivelyPolling && startMs !== null) {
            const observedLagMs = correctedNow - startMs;
            if (observedLagMs >= 5_000 && observedLagMs <= 42_000) {
              // Aim ~1s below observed publication lag so newly started tracks begin at 0:00-0:01
              const targetOffset = Math.max(0, observedLagMs - 1_000);
              updateStreamOffset(targetOffset);
            }
          }
        } else if (startMs !== null) {
          // Never stall at 0:00 if NPO published faster than our current offset
          const rawElapsed = correctedNow - startMs;
          if (rawElapsed >= 0 && rawElapsed < streamOffsetRef.current) {
            const tightened = Math.max(0, rawElapsed);
            streamOffsetRef.current = tightened;
            setStreamOffsetMs(tightened);
          }
        }

        if (nextKey) {
          lastTrackKeyRef.current = nextKey;
        }

        currentEndMsRef.current = json.current
          ? parseDutchTimeMs(json.current.endTime)
          : null;

        lastPollOkMsRef.current = clientNow;
        setData(json);
        setLastUpdatedMs(clientNow);
      } catch {
        // Keep previous data on transient error
      } finally {
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [updateStreamOffset]
  );

  // Adaptive polling loop (driven by raw studio endMs so we catch new tracks immediately):
  // - 5s normally during a track
  // - 2s with ?fresh=1 in the last 28s of a track AND while waiting between tracks
  // - pauses when tab hidden, refreshes immediately with ?fresh=1 on tab focus/visibility/online
  useEffect(() => {
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      if (cancelled) return;
      if (timeoutId) clearTimeout(timeoutId);

      if (document.visibilityState !== "visible") return;

      const correctedNow = Date.now() + clockOffsetRef.current;
      const endMs = currentEndMsRef.current;
      let delay = NORMAL_POLL_MS;
      let useFresh = false;

      if (endMs !== null) {
        const remaining = endMs - correctedNow;
        if (remaining <= PRE_END_WINDOW_MS) {
          delay = TRANSITION_POLL_MS;
          useFresh = true;
        } else if (remaining - PRE_END_WINDOW_MS < NORMAL_POLL_MS) {
          delay = Math.max(1200, remaining - PRE_END_WINDOW_MS);
        }
      }

      timeoutId = setTimeout(async () => {
        if (cancelled) return;
        await refresh(useFresh);
        scheduleNext();
      }, delay);
    };

    const runImmediate = async (fresh: boolean) => {
      if (timeoutId) clearTimeout(timeoutId);
      await refresh(fresh);
      scheduleNext();
    };

    void runImmediate(true);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void runImmediate(true);
      } else if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
    const onFocus = () => {
      if (document.visibilityState === "visible") {
        void runImmediate(true);
      }
    };
    const onOnline = () => void runImmediate(true);

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
    };
  }, [refresh]);

  // Smooth 1-second clock tick
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const correctedNowMs = nowMs + clockOffsetRef.current;
  const activeOffsetMs = syncMode === "stream" ? streamOffsetMs : 0;
  const effectiveNowMs = correctedNowMs - activeOffsetMs;

  let progressPct = 0;
  let elapsedSec = 0;
  let totalSec = 0;
  let remainingSec = 0;
  let isBetweenTracks = false;
  let betweenReason: BetweenTracksReason = "none";

  if (data?.current) {
    const startMs = parseDutchTimeMs(data.current.startTime);
    const endMs = parseDutchTimeMs(data.current.endTime);
    if (startMs && endMs && endMs > startMs) {
      totalSec = Math.round((endMs - startMs) / 1000);
      elapsedSec = Math.max(
        0,
        Math.min(totalSec, Math.round((effectiveNowMs - startMs) / 1000))
      );
      remainingSec = Math.max(0, Math.round((endMs - effectiveNowMs) / 1000));
      progressPct = Math.max(
        0,
        Math.min(100, ((effectiveNowMs - startMs) / (endMs - startMs)) * 100)
      );

      const overdueMs = effectiveNowMs - endMs;
      if (overdueMs > 3_000) {
        isBetweenTracks = true;
        const endMinute = getDutchMinute(endMs);
        const nowMinute = getDutchMinute(effectiveNowMs);
        const isTopOfHourWindow =
          endMinute >= 55 || nowMinute <= 6 || (endMinute >= 53 && overdueMs > 60_000);
        betweenReason = isTopOfHourWindow && overdueMs > 20_000 ? "news" : "dj";
      }
    }
  }

  const secondsSinceUpdate =
    lastUpdatedMs !== null ? Math.max(0, Math.round((nowMs - lastUpdatedMs) / 1000)) : null;

  return {
    data,
    loading,
    refresh,
    syncMode,
    setSyncMode,
    streamOffsetSec: Math.round(streamOffsetMs / 1000),
    effectiveNowMs,
    progressPct,
    elapsedSec,
    totalSec,
    remainingSec,
    isBetweenTracks,
    betweenReason,
    secondsSinceUpdate,
    justChanged,
  };
}
