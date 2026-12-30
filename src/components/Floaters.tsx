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

export function Floaters() {
  const [items, setItems] = useState<Floater[]>([]);
  useEffect(() => {
    const add: Listener = (more) => {
      // Cap what is on screen so a long tap streak stays light.
      setItems((list) => [...list, ...more].slice(-40));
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
          className="floater"
          style={
            {
              left: m.x,
              top: m.y,
              fontSize: m.size,
              "--drift": `${m.drift}px`,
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
