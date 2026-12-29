"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";

export interface MetricItem {
  label: string;
  value: string | number;
  detail?: string;
  onClick?: () => void;
}

export function MetricStrip({ items }: { items: MetricItem[] }) {
  return (
    <div
      className="surface-card grid divide-y divide-[var(--border)] overflow-hidden rounded-2xl sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
    >
      {items.map((item) => {
        const clickable = Boolean(item.onClick);
        const Tag = clickable ? "button" : "div";
        return (
          <Tag
            key={item.label}
            onClick={item.onClick}
            className={`group flex flex-col justify-between px-5 py-4 text-left transition-colors ${
              clickable ? "cursor-pointer hover:bg-[var(--surface-subtle)]" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                {item.label}
              </span>
              {clickable && (
                <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100" />
              )}
            </div>
            <div className="mt-2 truncate text-2xl font-semibold tracking-tight text-[var(--text)] tabular-nums">
              {item.value}
            </div>
            {item.detail && (
              <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">
                {item.detail}
              </p>
            )}
          </Tag>
        );
      })}
    </div>
  );
}

interface KpiCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  onClick?: () => void;
}

export function KpiCard({ label, value, sublabel, onClick }: KpiCardProps) {
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      onClick={onClick}
      className={`surface-card group flex flex-col justify-between rounded-2xl px-5 py-4 text-left transition-colors ${
        onClick ? "cursor-pointer hover:bg-[var(--surface-subtle)]" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--text-muted)]">{label}</span>
        {onClick && (
          <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100" />
        )}
      </div>
      <div className="mt-2 truncate text-2xl font-semibold tracking-tight text-[var(--text)] tabular-nums">
        {value}
      </div>
      {sublabel && (
        <span className="mt-1 truncate text-xs text-[var(--text-secondary)]">
          {sublabel}
        </span>
      )}
    </Wrapper>
  );
}
