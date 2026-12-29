"use client";

import { useCallback, useEffect, useState } from "react";
import type { LiveApiResponse } from "@/lib/types";

const POLL_INTERVAL_MS = 20_000;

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

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/live", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as LiveApiResponse;
      setData(json);
    } catch {
      // Keep previous data on transient network error
    } finally {
      setLoading(false);
    }
  }, []);

  // Poll every 20s while tab is visible
  useEffect(() => {
    refresh();
    let timer: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      if (timer) clearInterval(timer);
      timer = setInterval(() => {
        if (document.visibilityState === "visible") {
          refresh();
        }
      }, POLL_INTERVAL_MS);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };

    startPolling();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  // 1-second tick for smooth track progress bar
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Trigger an extra refresh shortly after the current track's endTime
  const currentEndTime = data?.current?.endTime || "";
  useEffect(() => {
    const endMs = parseDutchTimeMs(currentEndTime);
    if (!endMs) return;
    const delay = endMs - Date.now() + 3000;
    if (delay <= 0 || delay > 600_000) return;
    const t = setTimeout(() => {
      if (document.visibilityState === "visible") refresh();
    }, delay);
    return () => clearTimeout(t);
  }, [currentEndTime, refresh]);

  // Compute progress percentage (0..100) for current track
  let progressPct = 0;
  let elapsedSec = 0;
  let totalSec = 0;
  if (data?.current) {
    const startMs = parseDutchTimeMs(data.current.startTime);
    const endMs = parseDutchTimeMs(data.current.endTime);
    if (startMs && endMs && endMs > startMs) {
      totalSec = Math.round((endMs - startMs) / 1000);
      elapsedSec = Math.max(0, Math.min(totalSec, Math.round((nowMs - startMs) / 1000)));
      progressPct = Math.max(0, Math.min(100, ((nowMs - startMs) / (endMs - startMs)) * 100));
    }
  }

  return {
    data,
    loading,
    refresh,
    progressPct,
    elapsedSec,
    totalSec,
  };
}
