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
  /** "float": rises with a soft sway; "burst": shoots outwards from the centre, then fades. */
  kind: "float" | "burst";
  /** Burst: where it flies to (px from the start) and how much it spins (deg). */
  bx?: number;
  by?: number;
  spin?: number;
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
 * Long-press "big laugh": one large emoji rises softly, and a ring of small ones explodes out of
 * its centre (fast, then slowing, a little spin and fall) and fades.
 */
export function floatBigEmoji(emoji: string, from: Element | DOMRect | null) {
  if (!from || typeof window === "undefined") return;
  const rect = from instanceof Element ? from.getBoundingClientRect() : from;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // Keep the whole explosion on screen when the button sits at an edge.
  const x = Math.min(Math.max(rect.left + rect.width / 2, 95), window.innerWidth - 95);
  const y = Math.max(rect.top + rect.height * 0.3, 110);
  const rise = Math.min(280, Math.max(110, y - 40));
  const big: Floater = {
    id: nextId++,
    kind: "float",
    emoji,
    x,
    y,
    drift: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 5),
    rise,
    size: 64,
    duration: 2200,
    delay: 0,
  };
  const count = 18;
  const burst: Floater[] = reduced
    ? []
    : Array.from({ length: count }, (_, i) => {
        // Evenly around a circle with a little jitter, some flying further than others.
        const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const dist = 70 + Math.random() * 60;
        return {
          id: nextId++,
          kind: "burst" as const,
          emoji,
          x,
          y: y - 22, // from the big one's centre as it pops out
          bx: Math.cos(angle) * dist,
          // Downwards the burst is flatter, so it doesn't fall off the bottom of the screen.
          by: Math.sin(angle) * dist * (Math.sin(angle) > 0 ? 0.45 : 1),
          spin: (Math.random() - 0.5) * 120,
          drift: 0,
          rise: 0,
          size: 15 + Math.random() * 8,
          duration: 850 + Math.random() * 300,
          delay: 70,
        };
      });
  listeners.forEach((l) => l([big, ...burst]));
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
          className={m.kind === "burst" ? "floater floater-burst" : "floater"}
          style={
            {
              left: m.x,
              top: m.y,
              fontSize: m.size,
              "--drift": `${m.drift}px`,
              "--bx": `${m.bx ?? 0}px`,
              "--by": `${m.by ?? 0}px`,
              "--spin": `${m.spin ?? 0}deg`,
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
