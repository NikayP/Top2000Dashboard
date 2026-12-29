"use client";

import React from "react";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { EntryStatus } from "@/lib/types";

interface StatusBadgeProps {
  status: EntryStatus;
  delta: number | null;
  yearsAbsent?: number;
}

export function StatusBadge({ status, delta, yearsAbsent }: StatusBadgeProps) {
  if (status === "new") {
    return (
      <span className="inline-flex items-center rounded-full bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
        Nieuw
      </span>
    );
  }

  if (status === "reentry") {
    return (
      <span
        className="inline-flex items-center rounded-full bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"
        title={yearsAbsent ? `${yearsAbsent} jaar uit de lijst geweest` : "Terug in de lijst"}
      >
        Terug
      </span>
    );
  }

  if (status === "up" && delta !== null) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
        <ArrowUp className="h-3 w-3 stroke-[2.2]" />
        {delta}
      </span>
    );
  }

  if (status === "down" && delta !== null) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-700 tabular-nums dark:text-rose-400">
        <ArrowDown className="h-3 w-3 stroke-[2.2]" />
        {Math.abs(delta)}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center justify-center px-2 py-0.5 text-[11px] text-zinc-400 dark:text-zinc-600">
      <Minus className="h-3 w-3" />
    </span>
  );
}
