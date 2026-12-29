"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type RadioState = "idle" | "loading" | "playing" | "error";

const DEFAULT_STREAM = "https://icecast.omroep.nl/radio2-bb-mp3";

/**
 * Exact byte-level ICY metadata demuxer for Icecast streams.
 * Strips every (1 + L*16)-byte metadata block interleaved every `metaint` audio bytes
 * so pure MP3 frames reach MediaSource while emitting realtime StreamTitle changes.
 */
class IcyStreamDemuxer {
  private metaint: number;
  private mode: "audio" | "metaLen" | "metaBody" = "audio";
  private remaining: number;
  private metaChunks: number[] = [];
  private decoder = new TextDecoder("utf-8");
  private lastTitle = "";
  private onTitle: (title: string) => void;

  constructor(metaint: number, onTitle: (title: string) => void) {
    this.metaint = metaint;
    this.remaining = metaint;
    this.onTitle = onTitle;
  }

  process(chunk: Uint8Array): Uint8Array {
    if (this.metaint <= 0) return chunk;

    const audioSlices: Uint8Array[] = [];
    let totalAudio = 0;
    let offset = 0;

    while (offset < chunk.length) {
      if (this.mode === "audio") {
        const take = Math.min(this.remaining, chunk.length - offset);
        if (take > 0) {
          audioSlices.push(chunk.subarray(offset, offset + take));
          totalAudio += take;
          offset += take;
          this.remaining -= take;
        }
        if (this.remaining === 0) {
          this.mode = "metaLen";
        }
      } else if (this.mode === "metaLen") {
        const len = chunk[offset] * 16;
        offset += 1;
        if (len === 0) {
          this.mode = "audio";
          this.remaining = this.metaint;
        } else {
          this.mode = "metaBody";
          this.remaining = len;
          this.metaChunks = [];
        }
      } else {
        const take = Math.min(this.remaining, chunk.length - offset);
        for (let i = 0; i < take; i++) {
          this.metaChunks.push(chunk[offset + i]);
        }
        offset += take;
        this.remaining -= take;

        if (this.remaining === 0) {
          const text = this.decoder
            .decode(new Uint8Array(this.metaChunks))
            .replace(/\0+$/, "");
          const match = text.match(/StreamTitle='([^']*)'/);
          const title = match ? match[1].trim() : "";
          if (title && title !== this.lastTitle) {
            this.lastTitle = title;
            this.onTitle(title);
          }
          this.mode = "audio";
          this.remaining = this.metaint;
        }
      }
    }

    if (audioSlices.length === 1) return audioSlices[0];
    const out = new Uint8Array(totalAudio);
    let pos = 0;
    for (const s of audioSlices) {
      out.set(s, pos);
      pos += s.length;
    }
    return out;
  }
}

interface UseInstantRadioOptions {
  streamUrl?: string;
  onStreamTitleChange?: (streamTitle: string) => void;
}

/**
 * Instant-start live MP3 radio player using MediaSource Extensions (MSE) + fetch().
 * - Starts playback in ~200-350ms (skips native <audio> Icecast demuxer probing)
 * - Reads live inline ICY StreamTitle metadata directly from NPO's Icecast stream
 *   to trigger instant track-change refreshes the exact moment a song starts
 * - Automatically prunes old buffer memory for multi-hour listening
 * - Clean native <audio> fallback on browsers without MSE audio/mpeg (e.g. iOS Safari)
 */
export function useInstantRadio({
  streamUrl = DEFAULT_STREAM,
  onStreamTitleChange,
}: UseInstantRadioOptions = {}) {
  const [audioState, setAudioState] = useState<RadioState>("idle");
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolumeState] = useState(0.85);
  const [icyTitle, setIcyTitle] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const isMutedRef = useRef(false);
  const volumeRef = useRef(0.85);
  const onTitleRef = useRef(onStreamTitleChange);

  useEffect(() => {
    onTitleRef.current = onStreamTitleChange;
  }, [onStreamTitleChange]);

  const stopInternal = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";
    audio.volume = volumeRef.current;
    audioRef.current = audio;
    return () => {
      stopInternal();
      audioRef.current = null;
    };
  }, [stopInternal]);

  const startNativeFallback = useCallback(
    async (audio: HTMLAudioElement, url: string) => {
      audio.src = `${url}?t=${Date.now()}`;
      audio.muted = isMutedRef.current;
      audio.volume = volumeRef.current;
      try {
        await audio.play();
        setAudioState("playing");
      } catch {
        setAudioState("error");
      }
    },
    []
  );

  const startMseStream = useCallback(
    async (audio: HTMLAudioElement, url: string) => {
      const controller = new AbortController();
      abortRef.current = controller;

      const mediaSource = new MediaSource();
      const objUrl = URL.createObjectURL(mediaSource);
      objectUrlRef.current = objUrl;

      audio.src = objUrl;
      audio.muted = isMutedRef.current;
      audio.volume = volumeRef.current;

      // Request inline ICY metadata for instant millisecond track-change detection
      const fetchPromise = fetch(url, {
        signal: controller.signal,
        mode: "cors",
        cache: "no-store",
        headers: {
          "Icy-MetaData": "1",
        },
      });

      const sourceOpenPromise = new Promise<SourceBuffer>((resolve, reject) => {
        const onOpen = () => {
          try {
            const sb = mediaSource.addSourceBuffer("audio/mpeg");
            sb.mode = "sequence";
            resolve(sb);
          } catch (err) {
            reject(err);
          }
        };
        if (mediaSource.readyState === "open") onOpen();
        else mediaSource.addEventListener("sourceopen", onOpen, { once: true });
      });

      try {
        const [res, sourceBuffer] = await Promise.all([fetchPromise, sourceOpenPromise]);
        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status}`);
        }

        const metaintHeader = Number(res.headers.get("icy-metaint") || "0");
        const demuxer =
          metaintHeader > 0
            ? new IcyStreamDemuxer(metaintHeader, (title) => {
                setIcyTitle(title);
                onTitleRef.current?.(title);
              })
            : null;

        const reader = res.body.getReader();
        let playTriggered = false;
        let lastPruneSec = 0;

        const waitForUpdateEnd = () =>
          new Promise<void>((resolve) => {
            if (!sourceBuffer.updating) {
              resolve();
              return;
            }
            sourceBuffer.addEventListener("updateend", () => resolve(), { once: true });
          });

        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done || controller.signal.aborted) break;
          if (!value || value.byteLength === 0) continue;

          const audioChunk = demuxer ? demuxer.process(value) : value;
          if (audioChunk.byteLength === 0) continue;

          await waitForUpdateEnd();
          if (controller.signal.aborted || mediaSource.readyState !== "open") break;

          // Keep memory flat over long sessions
          if (
            audio.currentTime > 60 &&
            audio.currentTime - lastPruneSec > 30 &&
            sourceBuffer.buffered.length > 0
          ) {
            const start = sourceBuffer.buffered.start(0);
            const removeEnd = audio.currentTime - 30;
            if (removeEnd > start + 5) {
              try {
                sourceBuffer.remove(start, removeEnd);
                await waitForUpdateEnd();
                lastPruneSec = audio.currentTime;
              } catch {
                // Ignore prune race
              }
            }
          }

          if (controller.signal.aborted || mediaSource.readyState !== "open") break;

          try {
            sourceBuffer.appendBuffer(audioChunk as BufferSource);
          } catch {
            if (sourceBuffer.buffered.length > 0 && audio.currentTime > 10) {
              await waitForUpdateEnd();
              try {
                sourceBuffer.remove(0, audio.currentTime - 5);
                await waitForUpdateEnd();
                sourceBuffer.appendBuffer(audioChunk as BufferSource);
              } catch {
                // Skip chunk
              }
            }
          }

          if (!playTriggered) {
            playTriggered = true;
            await waitForUpdateEnd();
            if (!controller.signal.aborted) {
              if (sourceBuffer.buffered.length > 0) {
                const liveEdge = sourceBuffer.buffered.end(sourceBuffer.buffered.length - 1);
                if (liveEdge > 1.5) {
                  audio.currentTime = Math.max(0, liveEdge - 1.0);
                }
              }
              await audio.play();
              setAudioState("playing");
            }
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        stopInternal();
        console.warn("MSE stream fallback:", err);
        await startNativeFallback(audio, url);
      }

      // If stream ended unexpectedly while still supposed to be playing, reconnect cleanly
      if (!controller.signal.aborted) {
        stopInternal();
        setTimeout(() => {
          if (audioRef.current) {
            void startNativeFallback(audioRef.current, url);
          }
        }, 1200);
      }
    },
    [startNativeFallback, stopInternal]
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audioState === "playing" || audioState === "loading") {
      stopInternal();
      setAudioState("idle");
      return;
    }

    setAudioState("loading");
    const canUseMse =
      typeof window !== "undefined" &&
      "MediaSource" in window &&
      MediaSource.isTypeSupported("audio/mpeg");

    if (canUseMse) {
      void startMseStream(audio, streamUrl);
    } else {
      void startNativeFallback(audio, streamUrl);
    }
  }, [audioState, startMseStream, startNativeFallback, stopInternal, streamUrl]);

  const toggleMute = useCallback(() => {
    const next = !isMutedRef.current;
    isMutedRef.current = next;
    setIsMuted(next);
    if (audioRef.current) {
      audioRef.current.muted = next;
    }
  }, []);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      if (clamped > 0 && isMutedRef.current) {
        isMutedRef.current = false;
        setIsMuted(false);
        audioRef.current.muted = false;
      }
    }
  }, []);

  return {
    audioState,
    isMuted,
    volume,
    icyTitle,
    togglePlay,
    toggleMute,
    setVolume,
  };
}
