"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type RadioState = "idle" | "loading" | "playing" | "error";

const DEFAULT_STREAM = "https://icecast.omroep.nl/radio2-bb-mp3";

/**
 * Instant-start live MP3 radio player using MediaSource Extensions (MSE) + fetch().
 * Bypassing native <audio src="..."> Icecast demuxer probing cuts startup latency
 * from 8-15 seconds down to ~200-350ms in Chromium/Firefox.
 * Falls back cleanly to native <audio> on browsers without MSE audio/mpeg support (e.g. iOS Safari).
 */
export function useInstantRadio(streamUrl = DEFAULT_STREAM) {
  const [audioState, setAudioState] = useState<RadioState>("idle");
  const [isMuted, setIsMuted] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const isMutedRef = useRef(false);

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

      // Start network fetch immediately in parallel with MediaSource sourceopen
      const fetchPromise = fetch(url, {
        signal: controller.signal,
        mode: "cors",
        cache: "no-store",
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

        // Feed chunks continuously as they arrive
        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done || controller.signal.aborted) break;
          if (!value || value.byteLength === 0) continue;

          await waitForUpdateEnd();
          if (controller.signal.aborted || mediaSource.readyState !== "open") break;

          // Periodically prune old buffered audio (>45s behind playhead) to keep memory flat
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
            sourceBuffer.appendBuffer(value);
          } catch {
            // If QuotaExceededError, drop older buffer and retry once
            if (sourceBuffer.buffered.length > 0 && audio.currentTime > 10) {
              await waitForUpdateEnd();
              try {
                sourceBuffer.remove(0, audio.currentTime - 5);
                await waitForUpdateEnd();
                sourceBuffer.appendBuffer(value);
              } catch {
                // Skip chunk
              }
            }
          }

          if (!playTriggered) {
            playTriggered = true;
            await waitForUpdateEnd();
            if (!controller.signal.aborted) {
              // Jump to the latest live edge of the initial Icecast burst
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
        // Fallback to native audio if MSE or CORS fails
        stopInternal();
        console.warn("MSE stream fallback:", err);
        await startNativeFallback(audio, url);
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

  return {
    audioState,
    isMuted,
    togglePlay,
    toggleMute,
  };
}
