"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Play, RotateCcw, Sparkles, Timer } from "lucide-react";

export type DevNyeSimMode = "off" | "finale" | "post-midnight";

interface NewYearDevControlsProps {
  simMode: DevNyeSimMode;
  nyeDismissed: boolean;
  onSimulateFinale: () => void;
  onOpenNow: () => void;
  onSimulatePostMidnight: () => void;
  onReset: () => void;
}

export function NewYearDevControls({
  simMode,
  nyeDismissed,
  onSimulateFinale,
  onOpenNow,
  onSimulatePostMidnight,
  onReset,
}: NewYearDevControlsProps) {
  const [expanded, setExpanded] = useState(false);

  if (process.env.NODE_ENV !== "development") {
    return null;
  }

  const statusLabel =
    simMode === "finale"
      ? "Simulatie: Finale #1"
      : simMode === "post-midnight"
        ? "Simulatie: Na 00:00"
        : "Live NPO feed";

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
      {expanded && (
        <div className="surface-card w-64 rounded-2xl border border-[var(--border-strong)] p-3.5 shadow-xl">
          <div className="flex items-center justify-between gap-2 pb-2.5 text-[11px]">
            <span className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Dev · Nieuwjaar test
            </span>
            <span
              className={`rounded-full px-2 py-0.5 font-medium ${
                simMode === "off"
                  ? "bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
                  : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
              }`}
            >
              {statusLabel}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={onSimulateFinale}
              className="flex w-full items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-left text-xs font-medium text-[var(--text)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]"
            >
              <Timer className="h-3.5 w-3.5 shrink-0 text-[#e51d36]" />
              <span>Simuleer finale (#1, 10s)</span>
            </button>

            <button
              type="button"
              onClick={onOpenNow}
              className="flex w-full items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-left text-xs font-medium text-[var(--text)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#22c55e]" />
              <span>Toon scherm direct</span>
            </button>

            <button
              type="button"
              onClick={onSimulatePostMidnight}
              className="flex w-full items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-left text-xs font-medium text-[var(--text)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]"
            >
              <Play className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
              <span>Simuleer na 00:00</span>
            </button>

            <button
              type="button"
              onClick={onReset}
              className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset / Live hervatten</span>
            </button>
          </div>

          {nyeDismissed && (
            <p className="mt-2 text-[10px] text-[var(--text-muted)]">
              Status: weggeklikt (opgeslagen in localStorage)
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--text)] shadow-lg transition hover:bg-[var(--surface-subtle)]"
      >
        <span className="flex h-2 w-2 items-center justify-center">
          <span className="h-2 w-2 rounded-full bg-gradient-to-tr from-[#e51d36] via-[#22c55e] to-zinc-900" />
        </span>
        <span>NYE Dev</span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        ) : (
          <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        )}
      </button>
    </div>
  );
}
