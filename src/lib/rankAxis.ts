export interface RankYAxisConfig {
  domain: [number, number];
  ticks: number[];
}

const DEFAULT_RANK_AXIS: RankYAxisConfig = {
  domain: [1, 2000],
  ticks: [1, 500, 1000, 1500, 2000],
};

// Every step evenly divides 2000, guaranteeing crisp upper bounds up to #2000.
const NICE_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 400, 500] as const;

/**
 * Computes an auto-scaled inverted Y-axis domain and clean round ticks for
 * Top 2000 rank trajectory charts (#1 at top, #2000 at bottom).
 */
export function getRankYAxisConfig(ranks: (number | null | undefined)[]): RankYAxisConfig {
  const valid: number[] = [];
  for (const r of ranks) {
    if (typeof r === "number" && Number.isFinite(r) && r >= 1 && r <= 2000) {
      valid.push(r);
    }
  }

  if (valid.length === 0) {
    return DEFAULT_RANK_AXIS;
  }

  const minRank = Math.min(...valid);
  const maxRank = Math.max(...valid);
  const rawSpan = maxRank - minRank;

  // Clean presets for songs living entirely inside the Top 10
  if (minRank <= 3 && maxRank <= 5) {
    return { domain: [1, 5], ticks: [1, 2, 3, 4, 5] };
  }
  if (minRank <= 3 && maxRank <= 8) {
    return { domain: [1, 9], ticks: [1, 3, 5, 7, 9] };
  }
  if (minRank <= 3 && maxRank <= 10) {
    return { domain: [1, 10], ticks: [1, 4, 7, 10] };
  }

  // Breathing room before snapping to nice grid steps
  const pad =
    rawSpan === 0
      ? minRank < 15
        ? 2
        : Math.max(5, Math.min(100, Math.round(minRank * 0.08)))
      : Math.max(1, Math.round(rawSpan * 0.04));

  const targetMin = Math.max(1, minRank - pad);
  const targetMax = Math.min(2000, maxRank + pad);

  let best: { domain: [number, number]; ticks: number[]; score: number } | null = null;

  for (const step of NICE_STEPS) {
    let lo = Math.floor(targetMin / step) * step;
    let hi = Math.min(2000, Math.ceil(targetMax / step) * step);
    if (lo === 0) lo = 1;

    // Guarantee full containment of all actual rank points
    if (lo > minRank) {
      lo = Math.max(1, Math.floor(minRank / step) * step || 1);
    }
    if (hi < maxRank) {
      hi = Math.min(2000, Math.ceil(maxRank / step) * step);
    }
    if (hi <= lo) continue;

    let ticks: number[];
    if (lo === 1 && step === 1) {
      ticks = [];
      for (let t = 1; t <= hi; t += 1) ticks.push(t);
    } else if (lo === 1 && step === 2) {
      const oddHi = hi % 2 === 0 ? Math.min(2000, hi + 1) : hi;
      hi = oddHi;
      ticks = [];
      for (let t = 1; t <= hi; t += 2) ticks.push(t);
    } else if (lo === 1) {
      ticks = [1];
      for (let t = step; t <= hi; t += step) ticks.push(t);
    } else {
      ticks = [];
      for (let t = lo; t <= hi; t += step) ticks.push(t);
    }

    const tickCount = ticks.length;
    if (tickCount < 3 || tickCount > 6) continue;

    const span = hi - lo;
    const fill = rawSpan > 0 ? rawSpan / span : 0.5;
    // Prefer 4–5 ticks and avoid overly cramped bounds
    const tickPenalty = tickCount === 4 || tickCount === 5 ? 0 : 0.18;
    const crampedPenalty = fill > 0.94 ? (fill - 0.94) * 2 : 0;
    const score = fill - tickPenalty - crampedPenalty;

    if (!best || score > best.score) {
      best = { domain: [lo, hi], ticks, score };
    }
  }

  return best ? { domain: best.domain, ticks: best.ticks } : DEFAULT_RANK_AXIS;
}
