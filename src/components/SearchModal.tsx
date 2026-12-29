"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Music, Search, User, X } from "lucide-react";
import type { Song } from "@/lib/types";

interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  songs: Song[];
  onSelectSong: (song: Song) => void;
  onSelectArtist: (artist: string) => void;
}

export function SearchModal({
  open,
  onClose,
  songs,
  onSelectSong,
  onSelectArtist,
}: SearchModalProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const { matchedArtists, matchedSongs } = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        matchedArtists: ["Queen", "Beatles", "Coldplay", "BLØF", "Bruce Springsteen"],
        matchedSongs: songs.slice(0, 6),
      };
    }

    const artistCounts = new Map<string, number>();
    const songHits: Song[] = [];

    for (const s of songs) {
      if (s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)) {
        songHits.push(s);
      }
      for (const a of s.artists) {
        if (a.toLowerCase().includes(q)) {
          artistCounts.set(a, (artistCounts.get(a) || 0) + s.appearances);
        }
      }
    }

    const topArtists = Array.from(artistCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name]) => name);

    songHits.sort((a, b) => a.bestRank - b.bestRank);

    return {
      matchedArtists: topArtists,
      matchedSongs: songHits.slice(0, 10),
    };
  }, [query, songs]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3.5">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Zoek nummer, artiest of samenwerking…"
            className="flex-1 bg-transparent text-sm text-[var(--text)] placeholder-[var(--text-muted)] outline-none"
          />
          <button
            onClick={onClose}
            className="rounded-full p-1 text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            aria-label="Sluiten"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2.5">
          {matchedArtists.length > 0 && (
            <div className="mb-2">
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                Artiesten
              </div>
              {matchedArtists.map((artist) => (
                <button
                  key={artist}
                  onClick={() => {
                    onSelectArtist(artist);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-[var(--text)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <User className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span className="font-medium">{artist}</span>
                </button>
              ))}
            </div>
          )}

          {matchedSongs.length > 0 && (
            <div>
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                Nummers
              </div>
              {matchedSongs.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    onSelectSong(s);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition hover:bg-[var(--surface-subtle)]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Music className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[var(--text)]">
                        {s.title}
                      </div>
                      <div className="truncate text-xs text-[var(--text-secondary)]">
                        {s.artist} · {s.releaseYear}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-xs text-[var(--text-muted)] tabular-nums">
                    <div>Piek #{s.bestRank}</div>
                    <div>{s.appearances}×</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {matchedArtists.length === 0 && matchedSongs.length === 0 && (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              Geen resultaten voor &ldquo;{query}&rdquo;
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
