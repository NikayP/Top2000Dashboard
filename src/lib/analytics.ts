import type {
  ArtistRow,
  EntryStatus,
  LeaverEntry,
  RawDataset,
  Song,
  YearEntry,
} from "./types";

export function hydrateSongs(raw: RawDataset): Song[] {
  const { years } = raw.meta;
  const totalYears = years.length;

  return raw.songs.map((s) => {
    let appearances = 0;
    let bestRank = 9999;
    let bestYear = years[0];
    let worstRank = 0;
    let firstYear = 9999;
    let lastYear = 0;
    let sumRank = 0;
    let totalPoints = 0;
    const validRanks: number[] = [];

    for (let i = 0; i < totalYears; i++) {
      const r = s.r[i];
      if (r !== null) {
        appearances++;
        validRanks.push(r);
        sumRank += r;
        totalPoints += 2001 - r;
        if (r < bestRank) {
          bestRank = r;
          bestYear = years[i];
        }
        if (r > worstRank) worstRank = r;
        if (years[i] < firstYear) firstYear = years[i];
        if (years[i] > lastYear) lastYear = years[i];
      }
    }

    const avgRank = appearances > 0 ? sumRank / appearances : 0;
    let variance = 0;
    if (appearances > 1) {
      for (const r of validRanks) {
        variance += (r - avgRank) ** 2;
      }
      variance /= appearances;
    }

    return {
      id: s.id,
      artist: s.a,
      artists: s.as,
      title: s.t,
      releaseYear: s.y,
      decade: Math.floor(s.y / 10) * 10,
      country: s.c,
      language: s.l,
      day2026: s.d,
      hour2026: s.h,
      ranks: s.r,
      appearances,
      bestRank,
      bestYear,
      worstRank,
      firstYear,
      lastYear,
      avgRank: Math.round(avgRank),
      volatility: Math.round(Math.sqrt(variance)),
      totalPoints,
      isEvergreen: appearances === totalYears,
    };
  });
}

export function getYearEntries(songs: Song[], yearIndex: number): YearEntry[] {
  const entries: YearEntry[] = [];

  for (const song of songs) {
    const rank = song.ranks[yearIndex];
    if (rank === null) continue;

    const prevRank = yearIndex > 0 ? song.ranks[yearIndex - 1] : null;
    let status: EntryStatus = "same";
    let delta: number | null = null;
    let yearsAbsent = 0;

    if (yearIndex === 0) {
      status = "new";
    } else if (prevRank !== null) {
      delta = prevRank - rank; // positive = climbed
      status = delta > 0 ? "up" : delta < 0 ? "down" : "same";
    } else {
      // Check if it appeared in any earlier year
      let lastSeenIdx = -1;
      for (let i = yearIndex - 1; i >= 0; i--) {
        if (song.ranks[i] !== null) {
          lastSeenIdx = i;
          break;
        }
      }
      if (lastSeenIdx === -1) {
        status = "new";
      } else {
        status = "reentry";
        yearsAbsent = yearIndex - lastSeenIdx - 1;
      }
    }

    entries.push({ song, rank, prevRank, delta, status, yearsAbsent });
  }

  entries.sort((a, b) => a.rank - b.rank);
  return entries;
}

export function getLeavers(songs: Song[], yearIndex: number): LeaverEntry[] {
  if (yearIndex <= 0) return [];
  const leavers: LeaverEntry[] = [];

  for (const song of songs) {
    const rank = song.ranks[yearIndex];
    const prevRank = song.ranks[yearIndex - 1];
    if (rank === null && prevRank !== null) {
      let returnedLater = false;
      for (let i = yearIndex + 1; i < song.ranks.length; i++) {
        if (song.ranks[i] !== null) {
          returnedLater = true;
          break;
        }
      }
      leavers.push({ song, prevRank, returnedLater });
    }
  }

  leavers.sort((a, b) => a.prevRank - b.prevRank);
  return leavers;
}

export function getArtistLeaderboard(
  songs: Song[],
  yearIndex: number | "all",
  includeCollabs: boolean
): ArtistRow[] {
  const map = new Map<
    string,
    {
      name: string;
      country: string;
      count: number;
      prevCount: number;
      points: number;
      sumRank: number;
      bestRank: number;
      bestSongTitle: string;
      songs: { song: Song; rank: number; delta: number | null; status: EntryStatus }[];
    }
  >();

  const addCredit = (
    name: string,
    song: Song,
    rank: number,
    delta: number | null,
    status: EntryStatus,
    isPrevOnly = false
  ) => {
    let row = map.get(name);
    if (!row) {
      row = {
        name,
        country: song.country,
        count: 0,
        prevCount: 0,
        points: 0,
        sumRank: 0,
        bestRank: 9999,
        bestSongTitle: "",
        songs: [],
      };
      map.set(name, row);
    }
    if (row.country === "UNKNOWN" && song.country !== "UNKNOWN") {
      row.country = song.country;
    }
    if (isPrevOnly) {
      row.prevCount++;
      return;
    }
    row.count++;
    row.points += 2001 - rank;
    row.sumRank += rank;
    if (rank < row.bestRank) {
      row.bestRank = rank;
      row.bestSongTitle = song.title;
    }
    row.songs.push({ song, rank, delta, status });
  };

  if (yearIndex === "all") {
    for (const song of songs) {
      const credits = includeCollabs ? song.artists : [song.artist];
      for (const name of credits) {
        let row = map.get(name);
        if (!row) {
          row = {
            name,
            country: song.country,
            count: 0,
            prevCount: 0,
            points: 0,
            sumRank: 0,
            bestRank: 9999,
            bestSongTitle: "",
            songs: [],
          };
          map.set(name, row);
        }
        if (row.country === "UNKNOWN" && song.country !== "UNKNOWN") {
          row.country = song.country;
        }
        row.count += song.appearances;
        row.points += song.totalPoints;
        row.sumRank += song.avgRank * song.appearances;
        if (song.bestRank < row.bestRank) {
          row.bestRank = song.bestRank;
          row.bestSongTitle = song.title;
        }
        row.songs.push({ song, rank: song.bestRank, delta: null, status: "same" });
      }
    }
  } else {
    const entries = getYearEntries(songs, yearIndex);
    for (const entry of entries) {
      const credits = includeCollabs ? entry.song.artists : [entry.song.artist];
      for (const name of credits) {
        addCredit(name, entry.song, entry.rank, entry.delta, entry.status, false);
      }
    }
    if (yearIndex > 0) {
      for (const song of songs) {
        if (song.ranks[yearIndex - 1] !== null) {
          const credits = includeCollabs ? song.artists : [song.artist];
          for (const name of credits) {
            addCredit(name, song, song.ranks[yearIndex - 1]!, null, "same", true);
          }
        }
      }
    }
  }

  return Array.from(map.values())
    .filter((r) => r.count > 0)
    .map((r) => ({
      name: r.name,
      country: r.country,
      count: r.count,
      prevCount: r.prevCount,
      countDelta: yearIndex === "all" ? 0 : r.count - r.prevCount,
      points: r.points,
      avgRank: Math.round(r.sumRank / r.count),
      bestRank: r.bestRank,
      bestSongTitle: r.bestSongTitle,
      songs: r.songs.sort((a, b) => a.rank - b.rank),
    }))
    .sort((a, b) => b.count - a.count || b.points - a.points);
}

export function getArtistTimeline(
  songs: Song[],
  years: number[],
  artistNames: string[],
  includeCollabs: boolean,
  metric: "count" | "points" = "count"
) {
  return years.map((year, idx) => {
    const point: Record<string, number> = { year };
    for (const name of artistNames) {
      let val = 0;
      for (const song of songs) {
        const r = song.ranks[idx];
        if (r === null) continue;
        const match = includeCollabs
          ? song.artists.includes(name)
          : song.artist === name;
        if (match) {
          val += metric === "count" ? 1 : 2001 - r;
        }
      }
      point[name] = val;
    }
    return point;
  });
}

export function getMutationHistory(songs: Song[], years: number[]) {
  return years.slice(1).map((year, i) => {
    const idx = i + 1;
    let newcomers = 0;
    let reentries = 0;
    let leavers = 0;

    for (const song of songs) {
      const curr = song.ranks[idx];
      const prev = song.ranks[idx - 1];
      if (curr !== null && prev === null) {
        let seenBefore = false;
        for (let k = 0; k < idx - 1; k++) {
          if (song.ranks[k] !== null) {
            seenBefore = true;
            break;
          }
        }
        if (seenBefore) reentries++;
        else newcomers++;
      } else if (curr === null && prev !== null) {
        leavers++;
      }
    }

    return { year, newcomers, reentries, leavers, totalNew: newcomers + reentries };
  });
}

export function getDecadeEvolution(songs: Song[], years: number[]) {
  const decades = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
  return years.map((year, idx) => {
    const row: Record<string, number> = { year, avgAge: 0 };
    for (const d of decades) row[`d${d}`] = 0;
    let sumAge = 0;
    let count = 0;

    for (const s of songs) {
      if (s.ranks[idx] === null) continue;
      count++;
      sumAge += year - s.releaseYear;
      const clamped = Math.max(1950, Math.min(2020, s.decade));
      row[`d${clamped}`]++;
    }
    row.avgAge = count > 0 ? Number((sumAge / count).toFixed(1)) : 0;
    return row;
  });
}

export function getReleaseYearStats(songs: Song[], yearIndex: number | "all") {
  const map = new Map<number, { year: number; count: number; sumRank: number }>();
  for (const s of songs) {
    const active = yearIndex === "all" ? true : s.ranks[yearIndex] !== null;
    if (!active) continue;
    const rank = yearIndex === "all" ? s.avgRank : s.ranks[yearIndex]!;
    const cur = map.get(s.releaseYear) || { year: s.releaseYear, count: 0, sumRank: 0 };
    cur.count++;
    cur.sumRank += rank;
    map.set(s.releaseYear, cur);
  }
  return Array.from(map.values())
    .map((x) => ({
      year: x.year,
      count: x.count,
      avgRank: Math.round(x.sumRank / x.count),
    }))
    .sort((a, b) => a.year - b.year);
}

export function getCountryStats(
  songs: Song[],
  yearIndex: number | "all",
  countryNames: Record<string, string>
) {
  const map = new Map<string, number>();
  let total = 0;
  for (const s of songs) {
    const weight = yearIndex === "all" ? s.appearances : s.ranks[yearIndex] !== null ? 1 : 0;
    if (weight === 0) continue;
    total += weight;
    map.set(s.country, (map.get(s.country) || 0) + weight);
  }
  return Array.from(map.entries())
    .map(([code, count]) => ({
      code,
      name: countryNames[code] || code,
      count,
      share: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

export function getLanguageStats(songs: Song[], yearIndex: number | "all") {
  const map = new Map<string, number>();
  let total = 0;
  for (const s of songs) {
    const weight = yearIndex === "all" ? s.appearances : s.ranks[yearIndex] !== null ? 1 : 0;
    if (weight === 0) continue;
    total += weight;
    map.set(s.language, (map.get(s.language) || 0) + weight);
  }
  return Array.from(map.entries())
    .map(([language, count]) => ({
      language,
      count,
      share: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

export function getDutchOriginEvolution(songs: Song[], years: number[]) {
  return years.map((year, idx) => {
    let nlDutch = 0;
    let nlEnglish = 0;
    let nlOther = 0;
    for (const s of songs) {
      if (s.ranks[idx] === null || s.country !== "NL") continue;
      if (s.language === "Nederlands" || s.language === "Streektaal") nlDutch++;
      else if (s.language === "Engels") nlEnglish++;
      else nlOther++;
    }
    return {
      year,
      Nederlandstalig: nlDutch,
      "NL Engelstalig": nlEnglish,
      Overig: nlOther,
      Totaal: nlDutch + nlEnglish + nlOther,
    };
  });
}

export function getBroadcast2026(songs: Song[], yearIndex2026: number) {
  const byDay = new Map<
    string,
    Map<string, { song: Song; rank: number }[]>
  >();

  for (const s of songs) {
    const rank = s.ranks[yearIndex2026];
    if (rank === null || !s.day2026 || !s.hour2026) continue;
    if (!byDay.has(s.day2026)) byDay.set(s.day2026, new Map());
    const dayMap = byDay.get(s.day2026)!;
    if (!dayMap.has(s.hour2026)) dayMap.set(s.hour2026, []);
    dayMap.get(s.hour2026)!.push({ song: s, rank });
  }

  const days = Array.from(byDay.keys()).sort();
  return days.map((day) => {
    const hourMap = byDay.get(day)!;
    const hours = Array.from(hourMap.entries())
      .map(([hour, items]) => {
        items.sort((a, b) => b.rank - a.rank); // countdown order inside the hour
        const avgRelease = Math.round(
          items.reduce((acc, x) => acc + x.song.releaseYear, 0) / items.length
        );
        const nlCount = items.filter((x) => x.song.country === "NL").length;
        return { hour, items, avgRelease, nlCount };
      })
      .sort((a, b) => a.hour.localeCompare(b.hour));

    return { day, hours };
  });
}
