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
  kind: "float";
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

/* ---------- Long-press "big laugh" (shockwave) ----------
 * Drawn straight into the page with the Web Animations API (no React state): the big emoji pops
 * out and rises shaking with laughter, a gold shockwave spreads from it, and small emoji explode
 * out in two waves — a fast, far one and a slower, closer one. */

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const T = (dx: number, dy: number, s = 1, r = 0) =>
  `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${s}) rotate(${r}deg)`;

function fxLayer(): HTMLElement {
  let layer = document.getElementById("fx-layer");
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "fx-layer";
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = "position:fixed;inset:0;z-index:60;pointer-events:none;overflow:hidden";
    document.body.appendChild(layer);
  }
  return layer;
}

function addFx(style: Partial<CSSStyleDeclaration>, text = ""): HTMLElement {
  const el = document.createElement("span");
  el.textContent = text;
  el.style.position = "absolute";
  el.style.lineHeight = "1";
  el.style.willChange = "transform, opacity";
  Object.assign(el.style, style);
  fxLayer().appendChild(el);
  return el;
}

function run(el: HTMLElement, frames: Keyframe[], opts: KeyframeAnimationOptions) {
  const anim = el.animate(frames, { fill: "forwards", ...opts });
  anim.onfinish = () => el.remove();
  anim.oncancel = () => el.remove();
}

/** The big one: pop (0.3 → 1.35 → 1), then rise with a soft sway while rocking with laughter. */
function bigRise(emoji: string, x: number, y: number, rise: number, wobble: boolean) {
  const frames: Keyframe[] = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const p = i / steps;
    const scale = !wobble
      ? 1
      : p < 0.08
        ? 0.3 + (p / 0.08) * 1.05
        : p < 0.16
          ? 1.35 - ((p - 0.08) / 0.08) * 0.4
          : p < 0.22
            ? 0.95 + ((p - 0.16) / 0.06) * 0.05
            : 1;
    const rock = wobble ? Math.sin(p * Math.PI * 9) * 10 * (1 - p * 0.6) : 0;
    const sway = Math.sin(p * Math.PI * 2) * 6;
    const opacity = p < 0.05 ? p * 20 : p > 0.8 ? (1 - p) * 5 : 1;
    frames.push({ transform: T(sway, -rise * p, scale, rock), opacity });
  }
  const el = addFx({ left: `${x}px`, top: `${y}px`, fontSize: "64px", filter: "drop-shadow(0 6px 14px rgb(0 0 0 / 0.45))" }, emoji);
  run(el, frames, { duration: 2200, easing: "linear" });
}

/** A ring of small emoji shooting out from (x, y): fast, then slowing, a little spin and fall. */
function explode(emoji: string, x: number, y: number, n: number, near: number, far: number, duration: number, delay: number, size: [number, number]) {
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2 + rand(-0.25, 0.25);
    const dist = rand(near, far);
    const bx = Math.cos(angle) * dist;
    // Flatter downwards so the bottom of the burst stays on screen.
    const by = Math.sin(angle) * dist * (Math.sin(angle) > 0 ? 0.5 : 1);
    const spin = rand(-140, 140);
    const el = addFx({ left: `${x}px`, top: `${y}px`, fontSize: `${rand(size[0], size[1])}px`, opacity: "0" }, emoji);
    run(
      el,
      [
        { transform: T(0, 0, 0.2), opacity: 1 },
        { transform: T(bx, by, 1, spin * 0.7), opacity: 1, offset: 0.55 },
        { transform: T(bx * 1.12, by * 1.12 + 18, 0.85, spin), opacity: 0 },
      ],
      { duration: duration * rand(0.85, 1.15), delay, easing: "cubic-bezier(.12,.85,.3,1)" },
    );
  }
}

/** Gold ring that spreads and fades, with a soft flash in the middle. */
function shockwave(x: number, y: number, delay: number) {
  const ring = addFx({
    left: `${x}px`,
    top: `${y}px`,
    width: "20px",
    height: "20px",
    borderRadius: "50%",
    border: "3px solid #f4dc8a",
    boxShadow: "0 0 18px #f4dc8a",
    opacity: "0",
  });
  run(
    ring,
    [
      { transform: "translate(-50%,-50%) scale(1)", opacity: 0.9 },
      { transform: "translate(-50%,-50%) scale(9)", opacity: 0 },
    ],
    { duration: 650, delay, easing: "cubic-bezier(.1,.7,.3,1)" },
  );
  const flash = addFx({
    left: `${x}px`,
    top: `${y}px`,
    width: "110px",
    height: "110px",
    borderRadius: "50%",
    background: "radial-gradient(circle, rgb(255 236 170 / 0.55), transparent 65%)",
    opacity: "0",
  });
  run(
    flash,
    [
      { transform: "translate(-50%,-50%) scale(.4)", opacity: 1 },
      { transform: "translate(-50%,-50%) scale(1.3)", opacity: 0 },
    ],
    { duration: 380, delay, easing: "ease-out" },
  );
}

/** Long-press "big laugh" from the button (yours) or an avatar (someone else's). */
export function floatBigEmoji(emoji: string, from: Element | DOMRect | null) {
  if (!from || typeof window === "undefined" || typeof Element.prototype.animate !== "function") return;
  const rect = from instanceof Element ? from.getBoundingClientRect() : from;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // Keep the whole explosion on screen when the button sits at an edge.
  const x = Math.min(Math.max(rect.left + rect.width / 2, 95), window.innerWidth - 95);
  const y = Math.max(rect.top + rect.height * 0.3, 110);
  const rise = Math.min(300, Math.max(110, y - 60));
  bigRise(emoji, x, y, rise, !reduced);
  if (reduced) return;
  shockwave(x, y - 22, 60);
  explode(emoji, x, y - 22, 12, 95, 150, 850, 60, [16, 24]);
  explode(emoji, x, y - 22, 10, 45, 85, 1150, 160, [12, 17]);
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
