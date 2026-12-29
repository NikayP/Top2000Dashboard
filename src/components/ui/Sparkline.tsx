"use client";

import React from "react";

interface SparklineProps {
  ranks: (number | null)[];
  width?: number;
  height?: number;
  /** "log" makes top-50 movements clearly visible; "local" zooms to the song's own min/max */
  scale?: "log" | "local";
  className?: string;
}

const LOG_MAX = Math.log10(2000);

export function Sparkline({
  ranks,
  width = 88,
  height = 24,
  scale = "log",
  className = "",
}: SparklineProps) {
  const n = ranks.length;
  const padX = 2.5;
  const padY = 3;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const validPoints = ranks
    .map((r, i) => (r !== null ? { r, i } : null))
    .filter(Boolean) as { r: number; i: number }[];

  let minR = 1;
  let maxR = 2000;
  if (scale === "local" && validPoints.length > 0) {
    minR = Math.min(...validPoints.map((p) => p.r));
    maxR = Math.max(...validPoints.map((p) => p.r));
    if (minR === maxR) {
      minR = Math.max(1, minR - 1);
      maxR = Math.min(2000, maxR + 1);
    }
  }

  const getY = (r: number) => {
    if (scale === "local") {
      return padY + ((r - minR) / (maxR - minR)) * innerH;
    }
    // Logarithmic rank mapping: #1 -> 0, #10 -> 0.30, #100 -> 0.60, #2000 -> 1.0
    const t = Math.log10(Math.max(1, r)) / LOG_MAX;
    return padY + t * innerH;
  };

  const segments: string[] = [];
  let current: string[] = [];

  for (let i = 0; i < n; i++) {
    const r = ranks[i];
    if (r === null) {
      if (current.length > 0) {
        segments.push(current.join(" "));
        current = [];
      }
      continue;
    }
    const x = padX + (i / Math.max(1, n - 1)) * innerW;
    const y = getY(r);
    current.push(`${current.length === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  if (current.length > 0) segments.push(current.join(" "));

  const lastPoint = validPoints[validPoints.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`overflow-visible ${className}`}
      aria-hidden="true"
    >
      {segments.map((d, idx) => (
        <path
          key={idx}
          d={d}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-zinc-400 transition-colors group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-200"
        />
      ))}
      {lastPoint && (
        <circle
          cx={padX + (lastPoint.i / Math.max(1, n - 1)) * innerW}
          cy={getY(lastPoint.r)}
          r={2}
          className="fill-[var(--accent)]"
        />
      )}
    </svg>
  );
}
