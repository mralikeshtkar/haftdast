// Small line icons drawn to match the gold-on-lapis UI (stroke = currentColor).

type IconProps = { size?: number; className?: string };

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

/** Speech bubble with three dots. */
export function ChatIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z" />
      <circle cx="8.5" cy="9.5" r="0.6" fill="currentColor" />
      <circle cx="12" cy="9.5" r="0.6" fill="currentColor" />
      <circle cx="15.5" cy="9.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

/** Two chain links. */
export function LinkIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1.2 1.2" />
      <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1.2-1.2" />
    </svg>
  );
}

/** A tilted playing card with a small diamond: "tricks taken". */
export function CardIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} strokeWidth={2}>
      <rect x="6" y="3" width="12" height="18" rx="2" transform="rotate(10 12 12)" />
      <path d="M12.6 8.5l2 3.3-2.6 3.2-2-3.3z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Send arrow pointing left (the reading direction of right-to-left text); flip it for left-to-right. */
export function SendIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} strokeWidth={2.6}>
      <path d="M5 12h13M12 5l-7 7 7 7" />
    </svg>
  );
}

/** Chevron pointing down: "close this sheet". */
export function ChevronDownIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} strokeWidth={2.4}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/** Clock face: "waiting to be sent". */
export function ClockIcon({ size = 14, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} strokeWidth={2.2}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}

/** Door with an arrow leaving it (points left: the exit side in right-to-left; flip for LTR). */
export function ExitIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} strokeWidth={2}>
      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
      <path d="M10 8l-4 4 4 4M6 12h10" />
    </svg>
  );
}
