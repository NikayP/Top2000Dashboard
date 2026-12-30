import type { Song } from "./types";

export type MatchMode = "similar" | "opposite";
export type DiscoveryCategory = "rising" | "peaks" | "opposites" | "falling";
export type DiscoveryScope = "top250" | "top500" | "all" | "nl";

export interface KeyMoment {
  year: number;
  rankA: number | null;
  prevRankA: number | null;
  rankB: number | null;
  prevRankB: number | null;
}

export interface SongMatch {
  song: Song;
  /** Combined score in [-1, 1] */
  score: number;
  /** Human-friendly similarity score 0..99 */
  matchPct: number;
  overlap: number;
  sameArtist: boolean;
  /** Plain-Dutch one-liner hint */
  hint: string;
  keyMoment: KeyMoment | null;
}

export interface ArtistHint {
  artistName: string;
  syncedCount: number;
}

export interface DiscoveryPair {
  songA: Song;
  songB: Song;
  score: number;
  matchPct: number;
  hint: string;
  mode: MatchMode;
}

export interface ArtistSeries {
  name: string;
  country: string;
  songCount: number;
  totalPoints: number;
  pointsByYear: number[];
  countsByYear: number[];
}

export interface ArtistMatch {
  artist: ArtistSeries;
  score: number;
  matchPct: number;
  overlap: number;
  peakYear: number | null;
}

export interface DiscoveryArtistPair {
  artistA: ArtistSeries;
  artistB: ArtistSeries;
  score: number;
  matchPct: number;
  hint: string;
  mode: MatchMode;
}

const LOG_FLOOR = Math.log10(2150);

function logRankScore(rank: number | null): number {
  if (rank === null) return 0;
  return LOG_FLOOR - Math.log10(Math.max(1, rank));
}

function sharesAnyArtist(a: Song, b: Song): boolean {
  if (a.artist === b.artist) return true;
  for (const name of a.artists) {
    if (b.artists.includes(name)) return true;
  }
  return false;
}

/**
 * Trims a sharp first-year debut artifact (e.g. entering at #1883 then immediately jumping to #201)
 * so both trend and peak matching reflect the real multi-year trajectory instead of a debut spike.
 */
function getTrimmedRanks(ranks: (number | null)[]): (number | null)[] {
  const out = [...ranks];
  const firstIdx = out.findIndex((r) => r !== null);
  if (firstIdx > 0 && firstIdx + 1 < out.length && out[firstIdx + 1] !== null) {
    if (out[firstIdx]! > out[firstIdx + 1]! * 2.0) {
      out[firstIdx] = null;
    }
  }
  return out;
}

function getNetDirection(ranks: (number | null)[]): number {
  const valid = ranks.filter((r): r is number => r !== null);
  if (valid.length < 6) return 0;
  const k = Math.min(4, Math.floor(valid.length / 2));
  const startAvg = valid.slice(0, k).reduce((a, b) => a + b, 0) / k;
  const endAvg = valid.slice(-k).reduce((a, b) => a + b, 0) / k;
  const diff = logRankScore(endAvg) - logRankScore(startAvg); // positive = climbed
  if (diff > 0.22) return 1;
  if (diff < -0.22) return -1;
  return 0;
}

function pearsonWithPeak(
  xs: number[],
  ys: number[],
  idxs: number[]
): { r: number; bestIdx: number | null; topShare: number } | null {
  const n = xs.length;
  if (n < 4) return null;

  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;

  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const u = xs[i] - mx;
    const v = ys[i] - my;
    num += u * v;
    dx += u * u;
    dy += v * v;
  }

  if (dx < 1e-8 || dy < 1e-8) return null;
  const denom = Math.sqrt(dx * dy);
  const r = num / denom;
  const absR = Math.abs(r);

  let bestIdx: number | null = null;
  let bestVal = -Infinity;
  for (let i = 0; i < n; i++) {
    const term = ((xs[i] - mx) * (ys[i] - my)) / denom;
    const aligned = r >= 0 ? term : -term;
    if (aligned > bestVal) {
      bestVal = aligned;
      bestIdx = idxs[i];
    }
  }

  const topShare = absR > 1e-6 && bestVal > 0 ? bestVal / absR : 0;
  return { r, bestIdx, topShare };
}

interface CombinedStat {
  /** Combined score: 65% overall trajectory + 35% year-to-year swings */
  combined: number;
  rTrend: number;
  rPeaks: number | null;
  overlap: number;
  bestYearIndex: number | null;
  peakYearIndex: number | null;
  peakTopShare: number;
}

function computeCombinedSongStat(
  ranksA: (number | null)[],
  ranksB: (number | null)[],
  minOverlap: number
): CombinedStat | null {
  const T = ranksA.length;
  const lx: number[] = [];
  const ly: number[] = [];
  const lIdx: number[] = [];

  const dx: number[] = [];
  const dy: number[] = [];
  const dIdx: number[] = [];

  let seenA = ranksA[0] !== null;
  let seenB = ranksB[0] !== null;

  for (let i = 0; i < T; i++) {
    const rA = ranksA[i];
    const rB = ranksB[i];
    if (rA !== null && rB !== null) {
      lx.push(logRankScore(rA));
      ly.push(logRankScore(rB));
      lIdx.push(i);
    }
    if (i > 0) {
      const pA = ranksA[i - 1];
      const pB = ranksB[i - 1];
      const validA =
        (pA !== null && rA !== null) || (seenA && pA === null && rA !== null);
      const validB =
        (pB !== null && rB !== null) || (seenB && pB === null && rB !== null);
      if (validA && validB) {
        dx.push(logRankScore(rA) - logRankScore(pA));
        dy.push(logRankScore(rB) - logRankScore(pB));
        dIdx.push(i);
      }
    }
    if (rA !== null) seenA = true;
    if (rB !== null) seenB = true;
  }

  if (lx.length < minOverlap) return null;
  const trendRes = pearsonWithPeak(lx, ly, lIdx);
  if (!trendRes) return null;

  const peaksRes = dx.length >= Math.max(4, minOverlap - 2)
    ? pearsonWithPeak(dx, dy, dIdx)
    : null;

  const combined =
    peaksRes !== null
      ? 0.65 * trendRes.r + 0.35 * peaksRes.r
      : trendRes.r;

  return {
    combined,
    rTrend: trendRes.r,
    rPeaks: peaksRes?.r ?? null,
    overlap: lx.length,
    bestYearIndex: peaksRes?.bestIdx ?? trendRes.bestIdx,
    peakYearIndex: peaksRes?.bestIdx ?? null,
    peakTopShare: peaksRes?.topShare ?? 0,
  };
}

function buildHint(
  songA: Song,
  songB: Song,
  mode: MatchMode,
  sameArtist: boolean,
  stat: CombinedStat,
  keyMoment: KeyMoment | null
): string {
  if (mode === "opposite") {
    return "Bewegen precies tegenovergesteld";
  }
  if (sameArtist) {
    return "Zelfde artiest";
  }
  if (
    keyMoment &&
    stat.rPeaks !== null &&
    stat.rPeaks >= 0.55 &&
    stat.peakTopShare >= 0.28
  ) {
    const upA =
      keyMoment.rankA !== null &&
      (keyMoment.prevRankA === null || keyMoment.rankA < keyMoment.prevRankA);
    const upB =
      keyMoment.rankB !== null &&
      (keyMoment.prevRankB === null || keyMoment.rankB < keyMoment.prevRankB);
    if (upA && upB) return `Pieken allebei in ${keyMoment.year}`;
  }
  const netA = getNetDirection(getTrimmedRanks(songA.ranks));
  const netB = getNetDirection(getTrimmedRanks(songB.ranks));
  if (netA > 0 && netB > 0) return "Klimmen samen omhoog";
  if (netA < 0 && netB < 0) return "Zakken samen geleidelijk weg";
  if (songA.decade === songB.decade) return `Zelfde koers (${songA.decade}s)`;
  return "Lopen opvallend gelijk op";
}

function toSongMatch(
  anchor: Song,
  other: Song,
  years: number[],
  mode: MatchMode,
  stat: CombinedStat
): SongMatch {
  const sameArtist = sharesAnyArtist(anchor, other);
  const rawScore = mode === "opposite" ? -stat.combined : stat.combined;
  // Gentle shrinkage for very short overlaps so 4-year coincidences don't show 99%
  const overlapFactor = stat.overlap >= 12 ? 1 : stat.overlap / (stat.overlap + 1.5);
  const adjusted = rawScore * overlapFactor;
  const matchPct = Math.max(1, Math.min(99, Math.round(Math.abs(adjusted) * 100)));

  let keyMoment: KeyMoment | null = null;
  if (stat.bestYearIndex !== null) {
    const idx = stat.bestYearIndex;
    keyMoment = {
      year: years[idx],
      rankA: anchor.ranks[idx],
      prevRankA: idx > 0 ? anchor.ranks[idx - 1] : null,
      rankB: other.ranks[idx],
      prevRankB: idx > 0 ? other.ranks[idx - 1] : null,
    };
  }

  return {
    song: other,
    score: adjusted,
    matchPct,
    overlap: stat.overlap,
    sameArtist,
    hint: buildHint(anchor, other, mode, sameArtist, stat, keyMoment),
    keyMoment,
  };
}

export function computeDirectSongMatch(
  anchor: Song,
  other: Song,
  years: number[],
  mode: MatchMode
): SongMatch | null {
  const stat = computeCombinedSongStat(
    getTrimmedRanks(anchor.ranks),
    getTrimmedRanks(other.ranks),
    4
  );
  if (!stat) return null;
  return toSongMatch(anchor, other, years, mode, stat);
}

export function findSongMatches(
  anchor: Song,
  allSongs: Song[],
  years: number[],
  options: {
    mode: MatchMode;
    includeSameArtist: boolean;
    limit?: number;
  }
): SongMatch[] {
  const { mode, includeSameArtist, limit = 25 } = options;
  const trimmedA = getTrimmedRanks(anchor.ranks);
  const activeA = trimmedA.filter((r) => r !== null).length;
  if (activeA < 4) return [];

  const minOverlap = Math.max(4, Math.min(12, activeA - 1));
  const matches: SongMatch[] = [];

  for (const other of allSongs) {
    if (other.id === anchor.id) continue;
    if (other.appearances < minOverlap) continue;

    const sameArtist = sharesAnyArtist(anchor, other);
    if (!includeSameArtist && sameArtist) continue;

    const trimmedB = getTrimmedRanks(other.ranks);
    const stat = computeCombinedSongStat(trimmedA, trimmedB, minOverlap);
    if (!stat) continue;

    if (mode === "similar") {
      // Must share both direction and meaningful combined alignment
      if (stat.rTrend < 0.35 || stat.combined < 0.45) continue;
    } else {
      if (stat.rTrend > -0.45 || stat.combined > -0.42) continue;
    }

    matches.push(toSongMatch(anchor, other, years, mode, stat));
  }

  // Strictly sort by displayed percentage first, then exact score so list is always monotonic!
  matches.sort((a, b) => b.matchPct - a.matchPct || b.score - a.score);
  return matches.slice(0, limit);
}

export function getSameArtistHint(anchor: Song, allSongs: Song[]): ArtistHint | null {
  const trimmedA = getTrimmedRanks(anchor.ranks);
  const siblings = allSongs.filter(
    (s) => s.id !== anchor.id && sharesAnyArtist(anchor, s) && s.appearances >= 6
  );
  if (siblings.length === 0) return null;

  let syncedCount = 0;
  for (const s of siblings) {
    const stat = computeCombinedSongStat(trimmedA, getTrimmedRanks(s.ranks), 6);
    if (stat && stat.combined >= 0.52) syncedCount++;
  }

  if (syncedCount < 2) return null;
  return { artistName: anchor.artist, syncedCount };
}

/**
 * Curated, diverse discovery pairs for the visual 3x3 grid.
 */
export function getDiscoverySongPairs(
  songs: Song[],
  years: number[],
  category: DiscoveryCategory,
  scope: DiscoveryScope,
  limit = 45
): DiscoveryPair[] {
  const minApp = scope === "nl" ? 10 : 14;
  let pool = songs.filter((s) => {
    if (s.appearances < minApp) return false;
    if (scope === "top250") return s.bestRank <= 250;
    if (scope === "top500") return s.bestRank <= 500;
    if (scope === "nl") return s.country === "NL" && s.bestRank <= 800;
    return s.bestRank <= 1200;
  });

  if (pool.length > 620) {
    pool = [...pool].sort((a, b) => b.totalPoints - a.totalPoints).slice(0, 620);
  }

  const trimmedMap = new Map<number, (number | null)[]>();
  const dirMap = new Map<number, number>();
  for (const s of pool) {
    const tr = getTrimmedRanks(s.ranks);
    trimmedMap.set(s.id, tr);
    dirMap.set(s.id, getNetDirection(tr));
  }

  const candidates: DiscoveryPair[] = [];
  const minOv = scope === "nl" ? 10 : 13;

  if (category === "rising" || category === "falling") {
    const targetDir = category === "rising" ? 1 : -1;
    const filtered = pool.filter((s) => dirMap.get(s.id) === targetDir);

    for (let i = 0; i < filtered.length; i++) {
      const sA = filtered[i];
      const trA = trimmedMap.get(sA.id)!;
      for (let j = i + 1; j < filtered.length; j++) {
        const sB = filtered[j];
        if (sharesAnyArtist(sA, sB)) continue;
        const trB = trimmedMap.get(sB.id)!;
        const stat = computeCombinedSongStat(trA, trB, minOv);
        if (!stat || stat.rTrend < 0.8 || stat.combined < 0.72) continue;

        candidates.push({
          songA: sA,
          songB: sB,
          score: stat.combined,
          matchPct: Math.min(99, Math.round(stat.combined * 100)),
          hint:
            category === "rising"
              ? "Klimmen samen omhoog"
              : "Zakken samen geleidelijk weg",
          mode: "similar",
        });
      }
    }
    candidates.sort((a, b) => b.matchPct - a.matchPct || b.score - a.score);
  } else if (category === "peaks") {
    for (let i = 0; i < pool.length; i++) {
      const sA = pool[i];
      const trA = trimmedMap.get(sA.id)!;
      for (let j = i + 1; j < pool.length; j++) {
        const sB = pool[j];
        if (sharesAnyArtist(sA, sB)) continue;
        const trB = trimmedMap.get(sB.id)!;
        const stat = computeCombinedSongStat(trA, trB, minOv);
        if (!stat || stat.rPeaks === null || stat.rPeaks < 0.65 || stat.combined < 0.62) {
          continue;
        }
        const peakYear =
          stat.peakYearIndex !== null ? years[stat.peakYearIndex] : null;
        candidates.push({
          songA: sA,
          songB: sB,
          score: stat.rPeaks * 0.6 + stat.combined * 0.4,
          matchPct: Math.min(99, Math.round(stat.combined * 100)),
          hint: peakYear ? `Pieken samen in ${peakYear}` : "Pieken in dezelfde jaren",
          mode: "similar",
        });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
  } else {
    // Opposites
    for (let i = 0; i < pool.length; i++) {
      const sA = pool[i];
      const trA = trimmedMap.get(sA.id)!;
      for (let j = i + 1; j < pool.length; j++) {
        const sB = pool[j];
        if (sharesAnyArtist(sA, sB)) continue;
        const trB = trimmedMap.get(sB.id)!;
        const stat = computeCombinedSongStat(trA, trB, minOv);
        if (!stat || stat.rTrend > -0.82 || stat.combined > -0.68) continue;

        candidates.push({
          songA: sA,
          songB: sB,
          score: -stat.combined,
          matchPct: Math.min(99, Math.round(Math.abs(stat.combined) * 100)),
          hint: "Elkaars spiegelbeeld",
          mode: "opposite",
        });
      }
    }
    candidates.sort((a, b) => b.matchPct - a.matchPct || b.score - a.score);
  }

  const usedSongs = new Set<number>();
  const artistCounts = new Map<string, number>();
  const picked: DiscoveryPair[] = [];

  for (const item of candidates) {
    if (usedSongs.has(item.songA.id) || usedSongs.has(item.songB.id)) continue;
    const cA = artistCounts.get(item.songA.artist) ?? 0;
    const cB = artistCounts.get(item.songB.artist) ?? 0;
    if (cA >= 2 || cB >= 2) continue;

    usedSongs.add(item.songA.id);
    usedSongs.add(item.songB.id);
    artistCounts.set(item.songA.artist, cA + 1);
    artistCounts.set(item.songB.artist, cB + 1);
    picked.push(item);
    if (picked.length >= limit) break;
  }

  return picked;
}

export function buildArtistSeriesList(
  songs: Song[],
  years: number[],
  includeCollabs: boolean
): ArtistSeries[] {
  const T = years.length;
  const map = new Map<
    string,
    {
      name: string;
      country: string;
      songIds: Set<number>;
      pointsByYear: number[];
      countsByYear: number[];
    }
  >();

  for (const song of songs) {
    const credits = includeCollabs ? song.artists : [song.artist];
    for (const name of credits) {
      let entry = map.get(name);
      if (!entry) {
        entry = {
          name,
          country: song.country,
          songIds: new Set(),
          pointsByYear: new Array(T).fill(0),
          countsByYear: new Array(T).fill(0),
        };
        map.set(name, entry);
      }
      if (entry.country === "UNKNOWN" && song.country !== "UNKNOWN") {
        entry.country = song.country;
      }
      entry.songIds.add(song.id);
      for (let t = 0; t < T; t++) {
        const r = song.ranks[t];
        if (r !== null) {
          entry.countsByYear[t] += 1;
          entry.pointsByYear[t] += 2001 - r;
        }
      }
    }
  }

  const list: ArtistSeries[] = [];
  for (const entry of map.values()) {
    const activeYears = entry.countsByYear.filter((c) => c > 0).length;
    if (activeYears < 8 || entry.songIds.size < 2) continue;
    const totalPoints = entry.pointsByYear.reduce((a, b) => a + b, 0);
    list.push({
      name: entry.name,
      country: entry.country,
      songCount: entry.songIds.size,
      totalPoints,
      pointsByYear: entry.pointsByYear,
      countsByYear: entry.countsByYear,
    });
  }

  list.sort((a, b) => b.totalPoints - a.totalPoints);
  return list;
}

function computeCombinedArtistStat(a: ArtistSeries, b: ArtistSeries) {
  const sA = a.pointsByYear;
  const sB = b.pointsByYear;
  const T = sA.length;

  const lx: number[] = [];
  const ly: number[] = [];
  const lIdx: number[] = [];
  const dx: number[] = [];
  const dy: number[] = [];
  const dIdx: number[] = [];

  for (let i = 0; i < T; i++) {
    if (sA[i] > 0 || sB[i] > 0) {
      lx.push(sA[i]);
      ly.push(sB[i]);
      lIdx.push(i);
    }
    if (i > 0 && (sA[i] > 0 || sA[i - 1] > 0) && (sB[i] > 0 || sB[i - 1] > 0)) {
      dx.push(sA[i] - sA[i - 1]);
      dy.push(sB[i] - sB[i - 1]);
      dIdx.push(i);
    }
  }

  if (lx.length < 10) return null;
  const trendRes = pearsonWithPeak(lx, ly, lIdx);
  if (!trendRes) return null;
  const peaksRes = dx.length >= 8 ? pearsonWithPeak(dx, dy, dIdx) : null;

  const combined =
    peaksRes !== null ? 0.65 * trendRes.r + 0.35 * peaksRes.r : trendRes.r;

  return {
    combined,
    rTrend: trendRes.r,
    rPeaks: peaksRes?.r ?? null,
    overlap: lx.length,
    bestYearIndex: peaksRes?.bestIdx ?? trendRes.bestIdx,
  };
}

export function computeDirectArtistMatch(
  anchor: ArtistSeries,
  other: ArtistSeries,
  years: number[],
  mode: MatchMode
): ArtistMatch | null {
  const stat = computeCombinedArtistStat(anchor, other);
  if (!stat) return null;
  const raw = mode === "opposite" ? -stat.combined : stat.combined;
  return {
    artist: other,
    score: raw,
    matchPct: Math.max(1, Math.min(99, Math.round(Math.abs(raw) * 100))),
    overlap: stat.overlap,
    peakYear: stat.bestYearIndex !== null ? years[stat.bestYearIndex] : null,
  };
}

export function findArtistMatches(
  anchor: ArtistSeries,
  allArtists: ArtistSeries[],
  years: number[],
  mode: MatchMode,
  limit = 25
): ArtistMatch[] {
  const results: ArtistMatch[] = [];
  for (const other of allArtists) {
    if (other.name === anchor.name) continue;
    const stat = computeCombinedArtistStat(anchor, other);
    if (!stat) continue;

    if (mode === "similar") {
      if (stat.rTrend < 0.35 || stat.combined < 0.42) continue;
    } else {
      if (stat.rTrend > -0.4 || stat.combined > -0.38) continue;
    }

    const raw = mode === "opposite" ? -stat.combined : stat.combined;
    results.push({
      artist: other,
      score: raw,
      matchPct: Math.max(1, Math.min(99, Math.round(Math.abs(raw) * 100))),
      overlap: stat.overlap,
      peakYear: stat.bestYearIndex !== null ? years[stat.bestYearIndex] : null,
    });
  }

  results.sort((a, b) => b.matchPct - a.matchPct || b.score - a.score);
  return results.slice(0, limit);
}

export function getDiscoveryArtistPairs(
  artists: ArtistSeries[],
  years: number[],
  scope: DiscoveryScope,
  limit = 36
): DiscoveryArtistPair[] {
  const pool =
    scope === "nl"
      ? artists.filter((a) => a.country === "NL").slice(0, 120)
      : artists.slice(0, scope === "top250" ? 100 : 160);

  const candidates: DiscoveryArtistPair[] = [];

  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const stat = computeCombinedArtistStat(pool[i], pool[j]);
      if (!stat || stat.combined < 0.62) continue;
      const peakYear =
        stat.bestYearIndex !== null ? years[stat.bestYearIndex] : null;
      candidates.push({
        artistA: pool[i],
        artistB: pool[j],
        score: stat.combined,
        matchPct: Math.min(99, Math.round(stat.combined * 100)),
        hint:
          stat.rPeaks !== null && stat.rPeaks >= 0.55 && peakYear
            ? `Pieken samen in ${peakYear}`
            : "Zelfde langetermijnverloop",
        mode: "similar",
      });
    }
  }

  candidates.sort((a, b) => b.matchPct - a.matchPct || b.score - a.score);
  const used = new Set<string>();
  const picked: DiscoveryArtistPair[] = [];
  for (const c of candidates) {
    if (used.has(c.artistA.name) || used.has(c.artistB.name)) continue;
    used.add(c.artistA.name);
    used.add(c.artistB.name);
    picked.push(c);
    if (picked.length >= limit) break;
  }
  return picked;
}
