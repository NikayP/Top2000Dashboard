"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveApiResponse } from "@/lib/types";

const NORMAL_POLL_MS = 8_000;
const TRANSITION_POLL_MS = 2_500;
const PRE_END_WINDOW_MS = 12_000;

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

export function useLiveTop2000() {
  const [data, setData] = useState<LiveApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [lastUpdatedMs, setLastUpdatedMs] = useState<number | null>(null);
  const [justChanged, setJustChanged] = useState(false);

  const clockOffsetRef = useRef(0);
  const lastTrackKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const currentEndMsRef = useRef<number | null>(null);

  const refresh = useCallback(async (forceFresh = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const url = forceFresh ? `/api/live?fresh=1&t=${Date.now()}` : "/api/live";
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as LiveApiResponse;

      if (json.serverNowMs) {
        clockOffsetRef.current = json.serverNowMs - Date.now();
      }

      const nextKey = json.current
        ? `${json.current.rawTitle}|${json.current.startTime}`
        : null;

      if (nextKey && lastTrackKeyRef.current && nextKey !== lastTrackKeyRef.current) {
        setJustChanged(true);
        setTimeout(() => setJustChanged(false), 3000);
      }
      if (nextKey) {
        lastTrackKeyRef.current = nextKey;
      }

      currentEndMsRef.current = json.current
        ? parseDutchTimeMs(json.current.endTime)
        : null;

      setData(json);
      setLastUpdatedMs(Date.now());
    } catch {
      // Keep previous data on transient error
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  // Adaptive polling loop:
  // - 8s normally during a track
  // - 2.5s with ?fresh=1 in the last 12s of a track AND while waiting between tracks (DJ talk / news)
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
          // Near end of song or between songs: turbo poll with cache bypass
          delay = TRANSITION_POLL_MS;
          useFresh = true;
        } else if (remaining - PRE_END_WINDOW_MS < NORMAL_POLL_MS) {
          // Wake up right as we enter the pre-end window
          delay = Math.max(1500, remaining - PRE_END_WINDOW_MS);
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

  // Smooth 1-second studio clock tick
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const correctedNowMs = nowMs + clockOffsetRef.current;

  let progressPct = 0;
  let elapsedSec = 0;
  let totalSec = 0;
  let remainingSec = 0;
  let isBetweenTracks = false;

  if (data?.current) {
    const startMs = parseDutchTimeMs(data.current.startTime);
    const endMs = parseDutchTimeMs(data.current.endTime);
    if (startMs && endMs && endMs > startMs) {
      totalSec = Math.round((endMs - startMs) / 1000);
      elapsedSec = Math.max(
        0,
        Math.min(totalSec, Math.round((correctedNowMs - startMs) / 1000))
      );
      remainingSec = Math.max(0, Math.round((endMs - correctedNowMs) / 1000));
      progressPct = Math.max(
        0,
        Math.min(100, ((correctedNowMs - startMs) / (endMs - startMs)) * 100)
      );
      // Track ended more than 4s ago and NPO hasn't posted the next track yet (DJ talk / news)
      isBetweenTracks = correctedNowMs > endMs + 4_000;
    }
  }

  const secondsSinceUpdate =
    lastUpdatedMs !== null ? Math.max(0, Math.round((nowMs - lastUpdatedMs) / 1000)) : null;

  return {
    data,
    loading,
    refresh,
    progressPct,
    elapsedSec,
    totalSec,
    remainingSec,
    isBetweenTracks,
    secondsSinceUpdate,
    justChanged,
  };
}
