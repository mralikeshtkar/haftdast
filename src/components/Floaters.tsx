"use client";

import { useEffect, useState } from "react";

/**
 * Instagram-live style floating emoji. Anyone can call `floatEmoji` with a screen point; the single
 * <Floaters /> layer (mounted once on the online table) draws them rising, swaying and fading.
 */
interface Floater {
  id: number;
  emoji: string;
  x: number;
  y: number;
  /** "float": rise with a sway; "big": pop then rise; "spark": burst outwards then rise. */
  kind: "float" | "big" | "spark";
  /** Burst offset for sparks (px). */
  bx?: number;
  by?: number;
  /** Sideways sway (px), rise height (px), size (px), duration (ms), start delay (ms). */
  drift: number;
  rise: number;
  size: number;
  duration: number;
  delay: number;
}

type Listener = (items: Floater[]) => void;
const listeners = new Set<Listener>();
let nextId = 1;

/** Launch `count` copies of `emoji` (one per tap) from the top centre of `from` (an element or a rect). */
export function floatEmoji(emoji: string, from: Element | DOMRect | null, count = 1) {
  if (!from || typeof window === "undefined") return;
  const rect = from instanceof Element ? from.getBoundingClientRect() : from;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const y = rect.top + rect.height * 0.3;
  // Rise only as far as the screen allows (an avatar near the top still shows the whole flight).
  const room = Math.max(90, y - 12);
  const items: Floater[] = Array.from({ length: reduced ? 1 : count }, (_, i) => ({
    id: nextId++,
    kind: "float",
    emoji,
    // Straight up from the middle of the button; only a gentle sway of a few pixels.
    x: rect.left + rect.width / 2,
    y,
    drift: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 5),
    rise: Math.min(170 + Math.random() * 110, room * (0.75 + Math.random() * 0.25)),
    size: 26 + Math.random() * 6,
    duration: 1700 + Math.random() * 300,
    delay: i * 90,
  }));
  listeners.forEach((l) => l(items));
}

/**
 * Long-press "super" emote: one big emoji pops out and rises, with a burst of tiny ones around it.
 */
export function floatBigEmoji(emoji: string, from: Element | DOMRect | null) {
  if (!from || typeof window === "undefined") return;
  const rect = from instanceof Element ? from.getBoundingClientRect() : from;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // Keep the whole burst on screen when the button sits at an edge.
  const x = Math.min(Math.max(rect.left + rect.width / 2, 80), window.innerWidth - 80);
  const y = rect.top + rect.height * 0.3;
  const room = Math.max(110, y - 40);
  const rise = Math.min(260, room);
  const big: Floater = { id: nextId++, kind: "big", emoji, x, y, drift: 6, rise, size: 72, duration: 2300, delay: 0 };
  const sparks: Floater[] = reduced
    ? []
    : Array.from({ length: 16 }, (_, i) => {
        // Spread evenly around a circle, a little uneven so it doesn't look stamped.
        const angle = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const dist = 45 + Math.random() * 40;
        return {
          id: nextId++,
          kind: "spark" as const,
          emoji,
          x,
          y,
          bx: Math.cos(angle) * dist,
          by: Math.sin(angle) * dist * 0.8,
          drift: 0,
          rise: rise * (0.55 + Math.random() * 0.4),
          size: 15 + Math.random() * 7,
          duration: 1800 + Math.random() * 600,
          delay: 60 + Math.random() * 120,
        };
      });
  listeners.forEach((l) => l([big, ...sparks]));
}

export function Floaters() {
  const [items, setItems] = useState<Floater[]>([]);
  useEffect(() => {
    const add: Listener = (more) => {
      // Cap what is on screen so a long tap streak stays light.
      setItems((list) => [...list, ...more].slice(-60));
      const longest = Math.max(...more.map((m) => m.duration + m.delay));
      const ids = new Set(more.map((m) => m.id));
      setTimeout(() => setItems((list) => list.filter((m) => !ids.has(m.id))), longest + 50);
    };
    listeners.add(add);
    return () => {
      listeners.delete(add);
    };
  }, []);
  return (
    <div className="fixed inset-0 z-[60] pointer-events-none overflow-hidden" aria-hidden>
      {items.map((m) => (
        <span
          key={m.id}
          className={m.kind === "big" ? "floater floater-big" : m.kind === "spark" ? "floater floater-spark" : "floater"}
          style={
            {
              left: m.x,
              top: m.y,
              fontSize: m.size,
              "--drift": `${m.drift}px`,
              "--bx": `${m.bx ?? 0}px`,
              "--by": `${m.by ?? 0}px`,
              "--rise": `${-m.rise}px`,
              animationDuration: `${m.duration}ms`,
              animationDelay: `${m.delay}ms`,
            } as React.CSSProperties
          }
        >
          {m.emoji}
        </span>
      ))}
    </div>
  );
}
