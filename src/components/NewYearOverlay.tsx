"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { Sparkles, X } from "lucide-react";
import { EDITION_YEAR, NEW_YEAR } from "@/lib/newYearTrigger";

interface NewYearOverlayProps {
  open: boolean;
  onClose: () => void;
}

type FireworkColor = "red" | "green" | "black";

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  palette: FireworkColor | "tricolor";
  trail: { x: number; y: number }[];
  colorHex: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: FireworkColor;
  fillHex: string;
  rimHex: string;
  radius: number;
  alpha: number;
  decay: number;
  drag: number;
  gravity: number;
  trail: { x: number; y: number }[];
  twinkle: boolean;
  twinklePhase: number;
}

interface SkyFlash {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  rgb: string;
}

const RED_SHADES = ["#e51d36", "#ff2e4c", "#c81e3a", "#ff4d6d"];
const GREEN_SHADES = ["#16a34a", "#22c55e", "#00e676", "#10b981"];
const BLACK_RIMS = ["#f4f4f6", "#ff3b5c", "#22c55e", "#e4e4e7"];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function NewYearOverlay({ open, onClose }: NewYearOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const openedAtRef = useRef<number>(0);
  const launchSalvoRef = useRef<(() => void) | null>(null);

  // Lock body scroll & bind Escape key while open
  useEffect(() => {
    if (!open) return;
    openedAtRef.current = Date.now();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  // Red-Green-Black HTML5 Canvas Fireworks Engine
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const rockets: Rocket[] = [];
    const particles: Particle[] = [];
    const flashes: SkyFlash[] = [];

    const createParticle = (
      x: number,
      y: number,
      angle: number,
      speed: number,
      color: FireworkColor,
      isWillow = false
    ): Particle => {
      const fillHex =
        color === "red"
          ? pick(RED_SHADES)
          : color === "green"
            ? pick(GREEN_SHADES)
            : "#050507";
      const rimHex =
        color === "red"
          ? "#ffd6de"
          : color === "green"
            ? "#dcfce7"
            : pick(BLACK_RIMS);

      return {
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        fillHex,
        rimHex,
        radius: color === "black" ? 3.2 + Math.random() * 1.8 : 2.1 + Math.random() * 1.5,
        alpha: 1,
        decay: isWillow
          ? 0.0085 + Math.random() * 0.005
          : 0.012 + Math.random() * 0.008,
        drag: isWillow ? 0.982 : 0.972,
        gravity: isWillow ? 0.065 : 0.045,
        trail: [],
        twinkle: Math.random() < 0.35,
        twinklePhase: Math.random() * Math.PI * 2,
      };
    };

    const explode = (
      x: number,
      y: number,
      palette: FireworkColor | "tricolor"
    ) => {
      // Atmospheric sky flash behind the burst so black particles pop in crisp silhouette
      if (!prefersReducedMotion) {
        if (palette === "red") {
          flashes.push({ x, y, radius: 220, alpha: 0.24, rgb: "229, 29, 54" });
        } else if (palette === "green") {
          flashes.push({ x, y, radius: 220, alpha: 0.22, rgb: "34, 197, 94" });
        } else if (palette === "black") {
          // Bright crimson/emerald/silver backlight mist so obsidian sparks are unmistakable
          flashes.push({
            x,
            y,
            radius: 250,
            alpha: 0.3,
            rgb: Math.random() < 0.5 ? "229, 29, 54" : "34, 197, 94",
          });
          flashes.push({ x, y, radius: 130, alpha: 0.22, rgb: "244, 244, 246" });
        } else {
          flashes.push({ x, y, radius: 260, alpha: 0.22, rgb: "229, 29, 54" });
          flashes.push({
            x: x + 28,
            y: y - 12,
            radius: 240,
            alpha: 0.2,
            rgb: "34, 197, 94",
          });
        }
      }

      const scale = prefersReducedMotion ? 0.5 : 1;

      if (palette === "tricolor") {
        // Concentric rood-groen-zwart ring + core burst
        const outerCount = Math.round(36 * scale);
        const midCount = Math.round(28 * scale);
        const innerCount = Math.round(22 * scale);

        for (let i = 0; i < outerCount; i++) {
          const angle = (Math.PI * 2 * i) / outerCount + (Math.random() - 0.5) * 0.08;
          const speed = 4.6 + Math.random() * 1.4;
          particles.push(createParticle(x, y, angle, speed, "red"));
        }
        for (let i = 0; i < midCount; i++) {
          const angle = (Math.PI * 2 * i) / midCount + (Math.random() - 0.5) * 0.1;
          const speed = 3.1 + Math.random() * 1.1;
          particles.push(createParticle(x, y, angle, speed, "green"));
        }
        for (let i = 0; i < innerCount; i++) {
          const angle = (Math.PI * 2 * i) / innerCount + (Math.random() - 0.5) * 0.12;
          const speed = 1.6 + Math.random() * 1.1;
          particles.push(createParticle(x, y, angle, speed, "black"));
        }
        return;
      }

      const isWillow = Math.random() < 0.3;
      const count = Math.round((isWillow ? 52 : 64) * scale);

      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (1.2 + Math.random() * 4.8) * (isWillow ? 0.9 : 1);
        // Add subtle accent sparks from the other 2 club/tricolor tones in ~22% of particles
        let color: FireworkColor = palette;
        if (Math.random() < 0.22) {
          const others: FireworkColor[] = (["red", "green", "black"] as const).filter(
            (c) => c !== palette
          );
          color = pick(others);
        }
        particles.push(createParticle(x, y, angle, speed, color, isWillow));
      }
    };

    const launchRocket = (
      xRatio?: number,
      targetYRatio?: number,
      forcedPalette?: FireworkColor | "tricolor"
    ) => {
      const startX =
        xRatio !== undefined
          ? width * xRatio
          : width * (0.12 + Math.random() * 0.76);
      const targetY =
        targetYRatio !== undefined
          ? height * targetYRatio
          : height * (0.14 + Math.random() * 0.36);
      const palette: FireworkColor | "tricolor" =
        forcedPalette ??
        pick(["red", "green", "black", "tricolor", "tricolor"] as const);

      const colorHex =
        palette === "red"
          ? "#ff2e4c"
          : palette === "green"
            ? "#22c55e"
            : palette === "black"
              ? "#e4e4e7"
              : "#ff4d6d";

      const dist = height - targetY;
      const speed = Math.sqrt(2 * 0.14 * dist) + 0.8;

      rockets.push({
        x: startX,
        y: height + 10,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -speed,
        targetY,
        palette,
        trail: [],
        colorHex,
      });
    };

    const launchSalvo = () => {
      const sequence: { x: number; y: number; p: FireworkColor | "tricolor" }[] = [
        { x: 0.18, y: 0.26, p: "red" },
        { x: 0.35, y: 0.2, p: "black" },
        { x: 0.5, y: 0.18, p: "tricolor" },
        { x: 0.65, y: 0.2, p: "green" },
        { x: 0.82, y: 0.26, p: "tricolor" },
      ];
      sequence.forEach((item, idx) => {
        window.setTimeout(() => {
          launchRocket(item.x, item.y, item.p);
        }, idx * 110);
      });
    };

    launchSalvoRef.current = launchSalvo;

    // Immediate opening salvo so fireworks fill the sky right away
    launchRocket(0.22, 0.24, "red");
    launchRocket(0.5, 0.19, "tricolor");
    launchRocket(0.78, 0.24, "green");
    const openingTimer = window.setTimeout(() => {
      launchRocket(0.36, 0.28, "black");
      launchRocket(0.64, 0.28, "tricolor");
    }, 520);

    let lastTime = performance.now();
    let spawnAccumulator = 0;
    let rafId = 0;

    const spawnIntervalMs = prefersReducedMotion ? 1600 : 620;

    const animate = (now: number) => {
      const dtMs = Math.min(40, now - lastTime);
      const dt = dtMs / 16.6667; // normalize to 60fps
      lastTime = now;

      // Soft midnight trail clear
      ctx.fillStyle = "rgba(10, 11, 15, 0.22)";
      ctx.fillRect(0, 0, width, height);

      // Draw atmospheric sky flashes (backlighting black particles)
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
        grad.addColorStop(0, `rgba(${f.rgb}, ${f.alpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${f.rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();

        f.alpha -= 0.0085 * dt;
        if (f.alpha <= 0.005) {
          flashes.splice(i, 1);
        }
      }

      // Spawn new rockets
      spawnAccumulator += dtMs;
      if (spawnAccumulator >= spawnIntervalMs) {
        spawnAccumulator = 0;
        launchRocket();
        if (!prefersReducedMotion && Math.random() < 0.28) {
          launchRocket();
        }
      }

      // Update & draw rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 8) r.trail.shift();

        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.vy += 0.14 * dt;

        // Draw rocket trail
        if (r.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(r.trail[0].x, r.trail[0].y);
          for (let j = 1; j < r.trail.length; j++) {
            ctx.lineTo(r.trail[j].x, r.trail[j].y);
          }
          ctx.strokeStyle = r.colorHex;
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.75;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // Rocket head
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.8) {
          explode(r.x, r.y, r.palette);
          rockets.splice(i, 1);
        }
      }

      // Update & draw particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.trail.push({ x: p.x, y: p.y });
        const maxTrail = p.color === "black" ? 9 : 7;
        if (p.trail.length > maxTrail) p.trail.shift();

        p.vx *= Math.pow(p.drag, dt);
        p.vy *= Math.pow(p.drag, dt);
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha -= p.decay * dt;

        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }

        const flicker = p.twinkle
          ? 0.65 + 0.35 * Math.sin(now * 0.022 + p.twinklePhase)
          : 1;
        const effectiveAlpha = Math.max(0, Math.min(1, p.alpha * flicker));

        if (p.color === "black") {
          // Dark obsidian trail with subtle bright rim stroke so black streaks read cleanly
          if (p.trail.length > 1) {
            ctx.beginPath();
            ctx.moveTo(p.trail[0].x, p.trail[0].y);
            for (let j = 1; j < p.trail.length; j++) {
              ctx.lineTo(p.trail[j].x, p.trail[j].y);
            }
            ctx.strokeStyle = p.rimHex;
            ctx.lineWidth = p.radius * 1.15;
            ctx.globalAlpha = effectiveAlpha * 0.38;
            ctx.stroke();

            ctx.strokeStyle = "#050507";
            ctx.lineWidth = p.radius * 0.7;
            ctx.globalAlpha = effectiveAlpha * 0.92;
            ctx.stroke();
          }

          // Jet-black orb with high-contrast glowing rim
          ctx.globalAlpha = effectiveAlpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = p.fillHex;
          ctx.fill();
          ctx.lineWidth = 1.35;
          ctx.strokeStyle = p.rimHex;
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else {
          // Red & green glowing trails + bright spark cores
          if (p.trail.length > 1) {
            ctx.beginPath();
            ctx.moveTo(p.trail[0].x, p.trail[0].y);
            for (let j = 1; j < p.trail.length; j++) {
              ctx.lineTo(p.trail[j].x, p.trail[j].y);
            }
            ctx.strokeStyle = p.fillHex;
            ctx.lineWidth = p.radius * 0.95;
            ctx.lineCap = "round";
            ctx.globalAlpha = effectiveAlpha * 0.65;
            ctx.stroke();
          }

          ctx.globalAlpha = effectiveAlpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = p.fillHex;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2);
          ctx.fillStyle = p.rimHex;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      rafId = window.requestAnimationFrame(animate);
    };

    // Prime canvas with dark base so first frame is never transparent
    ctx.fillStyle = "#0a0b0f";
    ctx.fillRect(0, 0, width, height);
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.clearTimeout(openingTimer);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      launchSalvoRef.current = null;
    };
  }, [open]);

  const handleBackdropClick = useCallback(() => {
    // Small 600ms grace period prevents accidental dismissal if user was clicking right at 00:00
    if (Date.now() - openedAtRef.current < 600) return;
    onClose();
  }, [onClose]);

  const handleExtraSalvo = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    launchSalvoRef.current?.();
  }, []);

  if (!open) return null;

  return (
    <div
      className="animate-modal-overlay fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nye-overlay-title"
      onClick={handleBackdropClick}
    >
      {/* Fullscreen Red-Green-Black Fireworks Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full"
      />

      {/* Always-accessible top-right close button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        aria-label="Sluit nieuwjaarsscherm"
        className="fixed right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-zinc-200 backdrop-blur-md transition hover:border-white/30 hover:bg-black/80 hover:text-white sm:right-6 sm:top-6"
      >
        <X className="h-4 w-4" />
      </button>

      {/* Centered Festive Editorial Card */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-nye-panel relative z-10 w-full max-w-lg overflow-hidden rounded-3xl border border-white/15 bg-[#0c0d12]/78 p-7 text-center text-zinc-100 shadow-2xl backdrop-blur-md sm:p-10"
      >
        {/* Tricolor Rood · Groen · Zwart accent bar */}
        <div
          aria-hidden="true"
          className="mx-auto mb-5 flex h-1.5 w-28 overflow-hidden rounded-full border border-white/15"
        >
          <span className="flex-1 bg-[#e51d36]" />
          <span className="flex-1 bg-[#22c55e]" />
          <span className="flex-1 bg-[#09090b]" />
        </div>

        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
          Top 2000 · Editie {EDITION_YEAR} afgesloten
        </p>

        {/* Animated Year Reveal */}
        <div className="animate-nye-year mt-2 select-none text-7xl font-bold tracking-tight text-white tabular-nums sm:text-8xl">
          <span className="bg-gradient-to-r from-[#ff3b5c] via-white to-[#22c55e] bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(229,29,54,0.35)]">
            {NEW_YEAR}
          </span>
        </div>

        <h2
          id="nye-overlay-title"
          className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl"
        >
          Gelukkig nieuwjaar!
        </h2>

        {/* Actions */}
        <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-full items-center justify-center rounded-full bg-white px-6 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 sm:w-auto"
          >
            Verder naar het dashboard
          </button>

          <button
            type="button"
            onClick={handleExtraSalvo}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-5 text-xs font-medium text-zinc-200 transition hover:border-white/30 hover:bg-white/10 hover:text-white sm:w-auto"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#22c55e]" />
            Nog een salvo
          </button>
        </div>

        <p className="mt-4 text-[11px] text-zinc-500">
          Klik naast dit venster of druk op Esc om te sluiten
        </p>
      </div>
    </div>
  );
}
