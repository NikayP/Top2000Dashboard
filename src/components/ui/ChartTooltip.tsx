"use client";

import React from "react";

interface TooltipPayloadItem {
  name?: string | number;
  value?: string | number | null;
  color?: string;
  dataKey?: string | number;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
  labelFormatter?: (label: string | number) => string;
  valueFormatter?: (value: string | number | null | undefined, name: string) => [string, string];
}

export function ChartTooltip({
  active,
  payload,
  label,
  labelFormatter,
  valueFormatter,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const formattedLabel = labelFormatter && label !== undefined ? labelFormatter(label) : String(label ?? "");

  return (
    <div className="min-w-[140px] rounded-xl border border-[var(--border-strong)] bg-[var(--card)]/95 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md">
      {formattedLabel && (
        <p className="mb-1.5 font-medium text-[var(--text)] tabular-nums">
          {formattedLabel}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const rawName = String(entry.name ?? entry.dataKey ?? "");
          const [valText, nameText] = valueFormatter
            ? valueFormatter(entry.value, rawName)
            : [
                entry.value !== null && entry.value !== undefined
                  ? typeof entry.value === "number"
                    ? entry.value.toLocaleString("nl-NL")
                    : String(entry.value)
                  : "—",
                rawName,
              ];
          return (
            <div key={idx} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                {entry.color && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: entry.color }}
                  />
                )}
                <span className="max-w-[160px] truncate">{nameText}</span>
              </span>
              <span className="font-medium text-[var(--text)] tabular-nums">
                {valText}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
