"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/context";
import { seatColor } from "@/lib/seatColors";
import { ChatIcon, ChevronDownIcon, ClockIcon, SendIcon } from "./Icons";
import { CHAT_MAX_LENGTH, CHAT_REACTIONS, type ChatMessage } from "@/server/protocol";

interface ChatProps {
  messages: ChatMessage[];
  mySeat: number | null;
  onSend: (text: string) => void;
  /** Disable sending (e.g. while disconnected). */
  disabled?: boolean;
  /**
   * Newest message id the player has already seen, and the newest one already shown as a toast.
   * Kept by the parent so they survive the chat moving from the room lobby to the table.
   */
  seen: { read: number; toasted: number };
  onSeen: (seen: { read: number; toasted: number }) => void;
  /** People in the room, shown next to the title. */
  people?: number;
  /** Our messages still on their way, shown at the end with a clock (or a retry button). */
  outbox?: OutgoingMessage[];
  onRetry?: (clientId: string) => void;
  /** Connection lost: messages are queued, a note says so. */
  offline?: boolean;
  /** Names of the other players typing right now. */
  typingNames?: string[];
  onTyping?: (typing: boolean) => void;
  onReact?: (id: number, emoji: string) => void;
  /**
   * Bar only: the 😂 next to the bar floats up (and tells the table) instead of posting a chat
   * message. Without it, the 😂 sends a message.
   */
  onEmote?: (emoji: string, from: Element, big?: boolean) => void;
  /** "bar": a full-width message box (Plato-style), "button": a small icon button. */
  variant?: "bar" | "button";
  /** Pop new messages as a toast at the top (off when the table shows speech bubbles instead). */
  toast?: boolean;
}

/**
 * The part of the page that is actually visible. When the phone keyboard opens, browsers shrink
 * this (not the layout viewport), so a fixed sheet sized to it sits right above the keyboard
 * instead of sliding under it or dragging the page along.
 */
function useVisibleViewport(active: boolean) {
  const [box, setBox] = useState<{ top: number; height: number; keyboard: boolean } | null>(null);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!active || !vv) return;
    const update = () =>
      setBox({
        top: vv.offsetTop,
        height: vv.height,
        // A visible area well short of the window means an on-screen keyboard is up.
        keyboard: window.innerHeight - vv.height > 120,
      });
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      setBox(null);
    };
  }, [active]);
  return box;
}

/** Stop the page behind an open sheet from scrolling (iOS otherwise drags it with the keyboard). */
function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
      window.scrollTo(0, 0);
    };
  }, [active]);
}

/** A message of ours the server hasn't confirmed yet. */
export interface OutgoingMessage {
  clientId: string;
  text: string;
  at: number;
  /** "pending": waiting to be sent (e.g. offline); "failed": refused, tap to retry. */
  status: "pending" | "failed";
}

/** One-tap reaction next to the send button. */
const LAUGH = "😂";
/** How long to hold the table 😂 for a big laugh. */
const HOLD_MS = 500;

/** One to three emoji and nothing else: shown large, without a bubble. */
export function isEmojiOnly(text: string): boolean {
  const t = text.replace(/\s/g, "");
  if (!t || /[\p{L}\p{N}]/u.test(t)) return false;
  const count = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(t)].length;
  return count <= 3 && /\p{Extended_Pictographic}/u.test(t);
}

/**
 * In-room chat: an inline toggle button (place it wherever it fits) plus a bottom sheet and a
 * short toast for messages that arrive while the sheet is closed.
 */
export function Chat({
  messages,
  mySeat,
  onSend,
  disabled,
  seen,
  onSeen,
  variant = "button",
  toast: withToast = true,
  people,
  typingNames = [],
  outbox = [],
  onRetry,
  offline,
  onTyping,
  onReact,
  onEmote,
}: ChatProps) {
  const { t, f, n: num, dir } = useI18n();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragFrom = useRef<number | null>(null);
  /** First unread message when the chat was opened, if more than 3 were waiting: gets a divider. */
  const [dividerId, setDividerId] = useState<number | null>(null);
  const jumpToDivider = useRef(false);
  /** Message whose reaction picker is open, with where it sits on screen. */
  const [picker, setPicker] = useState<{ id: number; top: number; mine: boolean } | null>(null);
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  /** Holding the table 😂: charging towards a big laugh (fires after HOLD_MS). */
  const [charging, setCharging] = useState(false);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; fired: boolean } | null>(null);
  /** Finger left the button or the system took the touch: no laugh, ring off. */
  const cancelHold = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
    setCharging(false);
  };
  /** When we last told the room we're typing (0 = we're not). */
  const typingSince = useRef(0);
  const viewport = useVisibleViewport(open);
  useScrollLock(open);
  const inputRef = useRef<HTMLInputElement>(null);

  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  const fresh = open ? [] : messages.filter((m) => m.id > seen.read && m.seat !== mySeat);
  const unread = fresh.length;
  const toast = fresh.length ? fresh[fresh.length - 1] : null;
  const showToast = withToast && toast && toast.id > seen.toasted ? toast : null;

  // Hide the toast after a few seconds (the unread badge stays until the sheet is opened).
  useEffect(() => {
    if (!showToast) return;
    const id = setTimeout(() => onSeen({ read: seen.read, toasted: showToast.id }), 4000);
    return () => clearTimeout(id);
  }, [showToast, seen.read, onSeen]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (!el) return;
    const divider = jumpToDivider.current ? el.querySelector<HTMLElement>("[data-divider]") : null;
    jumpToDivider.current = false;
    // Opening with many unread: start at the "new messages" line; otherwise stick to the bottom.
    el.scrollTop = divider ? divider.offsetTop - 8 : el.scrollHeight;
  }, [open, messages.length, outbox.length, viewport?.height]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const stopTyping = () => {
    if (typingSince.current) onTyping?.(false);
    typingSince.current = 0;
  };
  const typed = (value: string) => {
    setDraft(value);
    if (!value.trim()) return stopTyping();
    // Re-announce every few seconds so the others' indicator doesn't time out mid-sentence.
    if (Date.now() - typingSince.current > 3000) {
      onTyping?.(true);
      typingSince.current = Date.now();
    }
  };
  const setSheet = (next: boolean) => {
    if (next && !open) {
      const unreadNow = messages.filter((m) => m.id > seen.read && m.seat !== mySeat);
      const divider = unreadNow.length > 3 ? unreadNow[0].id : null;
      setDividerId(divider);
      jumpToDivider.current = divider !== null;
    }
    if (!next) {
      stopTyping();
      setPicker(null);
    }
    setOpen(next);
    onSeen({ read: lastId, toasted: lastId });
  };

  /** Top of an element relative to the chat panel (the picker is positioned inside the panel). */
  const offsetInPanel = (el: HTMLElement) =>
    el.getBoundingClientRect().top - (panelRef.current?.getBoundingClientRect().top ?? 0);

  // Long press (or right click) on a message opens the reaction picker above it.
  const pressStart = (e: React.PointerEvent<HTMLElement>, id: number, mine: boolean) => {
    if (!onReact) return;
    const target = e.currentTarget;
    const { clientX: x, clientY: y } = e;
    press.current = {
      x,
      y,
      timer: setTimeout(() => {
        press.current = null;
        setPicker({ id, top: offsetInPanel(target), mine });
        navigator.vibrate?.(10);
      }, 450),
    };
  };
  const pressMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) pressEnd();
  };
  const pressEnd = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  const pressHandlers = (m: ChatMessage, mine: boolean) =>
    onReact
      ? {
          onPointerDown: (e: React.PointerEvent<HTMLElement>) => pressStart(e, m.id, mine),
          onPointerMove: pressMove,
          onPointerUp: pressEnd,
          onPointerLeave: pressEnd,
          onPointerCancel: pressEnd,
          onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
            e.preventDefault();
            pressEnd();
            setPicker({ id: m.id, top: offsetInPanel(e.currentTarget), mine });
          },
        }
      : {};
  const react = (id: number, emoji: string) => {
    onReact?.(id, emoji);
    setPicker(null);
  };
  /** Reaction chips under a message: emoji + count; yours is outlined in gold, tap to toggle. */
  const chips = (m: ChatMessage, mine: boolean) => {
    const entries = Object.entries(m.reactions ?? {}).filter(([, seats]) => seats.length > 0);
    if (!entries.length) return null;
    return (
      <div className={`relative z-[1] -mt-1.5 flex gap-1 ${mine ? "self-end me-2.5" : "self-start ms-2.5"}`}>
        {entries.map(([emoji, seats]) => {
          const minePick = mySeat !== null && seats.includes(mySeat);
          return (
            <button
              key={emoji}
              type="button"
              onClick={() => onReact?.(m.id, emoji)}
              className={`flex items-center gap-0.5 rounded-full px-1.5 py-px text-[11px] leading-5 border transition active:scale-90 ${
                minePick ? "border-gold bg-gold/20 text-gold-light" : "border-white/20 bg-lapis-dark text-sand"
              }`}
            >
              <span className="text-[13px]">{emoji}</span>
              {seats.length > 1 && <span>{num(seats.length)}</span>}
            </button>
          );
        })}
      </div>
    );
  };

  const send = () => {
    const text = draft.trim();
    if (!text || disabled) return;
    onSend(text);
    setDraft("");
    stopTyping();
    // Keep the chat open and the keyboard up for the next message.
    inputRef.current?.focus();
  };

  const time = (at: number) =>
    new Date(at).toLocaleTimeString(dir === "rtl" ? "fa-IR" : "en-GB", { hour: "2-digit", minute: "2-digit" });

  return (
    <>
      {variant === "bar" ? (
        // Same look as the open chat's input row: a glass capsule (tap to open the chat) and the
        // round 😂 button, which sends the laugh straight from the table.
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="glass flex-1 min-w-0 h-[50px] rounded-full flex items-center gap-2.5 ps-[1.125rem] pe-1.5 text-start active:scale-[0.99] transition"
            onClick={() => setSheet(true)}
          >
            <span className="flex-1 truncate text-base text-sand/55">{t.chatPlaceholder}</span>
            {unread > 0 ? (
              <span className="flex-none min-w-[38px] h-[38px] px-2 rounded-full grid place-items-center bg-brick text-parchment text-sm font-black">
                {unread > 9 ? "9+" : num(unread)}
              </span>
            ) : (
              <span className="flex-none w-[38px] h-[38px] rounded-full grid place-items-center bg-white/10 text-sand/50">
                <SendIcon size={20} className={dir === "rtl" ? "" : "-scale-x-100"} />
              </span>
            )}
          </button>
          <button
            type="button"
            className={`icon-btn emote-charge !w-[50px] !h-[50px] text-[26px] leading-none select-none [-webkit-touch-callout:none] touch-none disabled:opacity-40 ${
              charging ? "charging" : ""
            }`}
            aria-label={LAUGH}
            disabled={disabled}
            // Tap: one small 😂. Hold: the ring fills, then one big 😂 bursts out with tiny ones.
            onPointerDown={(e) => {
              if (!onEmote) return;
              const el = e.currentTarget;
              setCharging(true);
              hold.current = {
                fired: false,
                timer: setTimeout(() => {
                  if (hold.current) hold.current.fired = true;
                  setCharging(false);
                  navigator.vibrate?.(25);
                  onEmote(LAUGH, el, true);
                }, HOLD_MS),
              };
            }}
            onPointerUp={(e) => {
              const h = hold.current;
              hold.current = null;
              setCharging(false);
              if (!h) return;
              clearTimeout(h.timer);
              if (!h.fired) onEmote?.(LAUGH, e.currentTarget);
            }}
            onPointerLeave={cancelHold}
            onPointerCancel={cancelHold}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => {
              // Pointer taps are handled above; this is for the keyboard (and bars without onEmote).
              if (!onEmote) onSend(LAUGH);
              else if (e.detail === 0) onEmote(LAUGH, e.currentTarget);
            }}
          >
            {LAUGH}
          </button>
        </div>
      ) : (
      <button
        className="btn btn-ghost !py-1.5 !px-2 text-xs relative"
        onClick={() => setSheet(!open)}
        aria-label={t.chat}
      >
        <ChatIcon size={18} className="text-gold-light" />
        <span className="hidden sm:inline">{t.chat}</span>
        {unread > 0 && (
          <span className="absolute -top-1.5 -end-1.5 min-w-5 h-5 px-1 rounded-full bg-brick text-parchment text-[11px] font-bold grid place-items-center">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      )}

      {showToast && (
        <button
          className="fixed z-40 top-[calc(env(safe-area-inset-top)+3.5rem)] left-1/2 -translate-x-1/2 panel px-4 py-2 text-sm max-w-[90vw] pop text-start"
          dir={dir}
          onClick={() => setSheet(true)}
        >
          <span className="text-gold-light font-bold">{showToast.name}: </span>
          <span className="break-words">{showToast.text}</span>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-x-0 top-0 h-dvh z-40 flex items-end sm:items-center justify-center overscroll-none"
          style={viewport ? { top: viewport.top, height: viewport.height } : undefined}
          dir={dir}
        >
          <button
            className="absolute inset-0 bg-lapis-dark/50"
            aria-label={t.back}
            onClick={() => setSheet(false)}
          />
          {/* Phones: 80% of the screen; with the keyboard up, all the visible space above it.
              Larger screens: a centred card. */}
          <div
            ref={panelRef}
            className={`relative panel w-full sm:max-w-md sm:h-[28rem] sm:!rounded-2xl flex flex-col !border-x-0 !border-b-0 sm:!border ${
              viewport?.keyboard
                ? "h-full !rounded-none"
                : "h-[80%] !rounded-b-none !rounded-t-3xl pb-[env(safe-area-inset-bottom)] sm:pb-0"
            }`}
          >
            {/* Header: drag handle (pull down to close), title with the head count, close button. */}
            <div
              className="flex-none touch-none select-none"
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest("button")) return; // let the close button click
                dragFrom.current = e.clientY;
                // Keep receiving the pointer after the finger leaves the header.
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerUp={(e) => {
                if (dragFrom.current !== null && e.clientY - dragFrom.current > 50) setSheet(false);
                dragFrom.current = null;
              }}
              onPointerCancel={() => (dragFrom.current = null)}
            >
              <div className="w-11 h-[5px] rounded-full bg-gold-light/35 mx-auto mt-2" aria-hidden />
              <div className="flex items-center justify-between gap-3 px-4 pt-1.5 pb-2.5">
                <span className="flex items-center gap-2 min-w-0">
                  <ChatIcon size={20} className="text-gold-light flex-none" />
                  <span className="text-[17px] font-black text-gold-light">{t.chat}</span>
                  {people ? (
                    <span className="text-xs text-sand truncate">· {f(t.peopleCount, { n: num(people) })}</span>
                  ) : null}
                </span>
                <button
                  type="button"
                  className="flex-none w-9 h-9 rounded-full grid place-items-center text-gold-light bg-white/[0.07] border border-white/15 hover:bg-white/[0.12] active:scale-90 transition"
                  aria-label={t.closeChat}
                  onClick={() => setSheet(false)}
                >
                  <ChevronDownIcon size={20} />
                </button>
              </div>
            </div>
            {/* Messenger-style list: grouped bubbles with a sharp corner on the
                sender's side, name in the sender's seat colour, time (and a sent tick) inside. */}
            <div ref={listRef} className="flex-1 overflow-y-auto px-3 py-2 flex flex-col">
              {messages.length === 0 && <p className="text-sm text-sand/70 text-center mt-6">{t.noMessages}</p>}
              {messages.map((m, i) => {
                const mine = m.seat === mySeat;
                const prev = messages[i - 1];
                // Same sender within two minutes continues a group.
                const first = !prev || prev.seat !== m.seat || m.at - prev.at > 120_000;
                const side = mine ? "self-end items-end" : "self-start items-start";
                const divider =
                  m.id === dividerId ? (
                    <div data-divider className="flex items-center gap-2 mt-3 mb-1 text-[11px] font-bold text-gold-light">
                      <span className="flex-1 h-px bg-gold-light/50" />
                      {t.newMessages}
                      <span className="flex-1 h-px bg-gold-light/50" />
                    </div>
                  ) : null;
                const name = !mine && first && (
                  <div className="text-[11px] font-bold leading-4" style={{ color: seatColor(m.seat) }}>
                    {m.name}
                  </div>
                );
                const pressable = "select-none [-webkit-touch-callout:none]";
                if (isEmojiOnly(m.text)) {
                  return (
                    <Fragment key={m.id}>
                      {divider}
                      <div
                        data-id={m.id}
                        className={`flex flex-col ${side} ${pressable} ${first ? "mt-2" : "mt-0.5"}`}
                        {...pressHandlers(m, mine)}
                      >
                        {name}
                        <div className="text-4xl leading-tight">{m.text}</div>
                      </div>
                      {chips(m, mine)}
                    </Fragment>
                  );
                }
                // Corners: the sender's side is sharp at the bottom, and at the top too inside a group.
                const corners = mine
                  ? `rounded-2xl rounded-ee-[5px] ${first ? "" : "rounded-se-[5px]"}`
                  : `rounded-2xl rounded-es-[5px] ${first ? "" : "rounded-ss-[5px]"}`;
                return (
                  <Fragment key={m.id}>
                    {divider}
                    <div
                      data-id={m.id}
                      {...pressHandlers(m, mine)}
                      className={`${pressable} ${picker?.id === m.id ? "relative z-50 scale-[1.03] shadow-[0_10px_30px_rgb(0_0_0/0.55)]" : ""} transition-transform max-w-[78%] px-3 pt-1.5 pb-1 text-[14px] leading-snug shadow-[0_1px_2px_rgb(0_0_0/0.25)] ${side} ${corners} ${
                        first ? "mt-2" : "mt-0.5"
                      } ${mine ? "bg-gradient-to-b from-[#e9c868] to-gold text-ink" : "bg-[#1d3a70] text-parchment"}`}
                    >
                      {name}
                      <div className="break-words whitespace-pre-wrap" dir="auto">
                        {m.text}
                      </div>
                      <div
                        className={`flex items-center justify-end gap-1 text-[10px] leading-4 mt-0.5 ${
                          mine ? "text-ink/60" : "text-sand/60"
                        }`}
                      >
                        <span>{time(m.at)}</span>
                        {mine && <span title={t.sent}>✓</span>}
                      </div>
                    </div>
                    {chips(m, mine)}
                  </Fragment>
                );
              })}
              {outbox.map((o) => {
                const failed = o.status === "failed";
                const bubbleCls = isEmojiOnly(o.text)
                  ? "text-4xl leading-tight"
                  : `px-3 pt-1.5 pb-1 text-[14px] leading-snug rounded-2xl rounded-ee-[5px] ${
                      failed ? "bg-brick/80 text-parchment" : "bg-gradient-to-b from-[#e9c868] to-gold text-ink"
                    }`;
                return (
                  <div key={o.clientId} className="self-end max-w-[78%] flex flex-col items-end mt-2 opacity-75">
                    <div className={bubbleCls}>
                      <div className="break-words whitespace-pre-wrap" dir="auto">
                        {o.text}
                      </div>
                    </div>
                    {failed ? (
                      <button
                        type="button"
                        className="mt-0.5 text-[11px] font-bold text-red-300 underline underline-offset-2"
                        onClick={() => onRetry?.(o.clientId)}
                      >
                        {t.sendFailedRetry}
                      </button>
                    ) : (
                      <span className="mt-0.5 flex items-center gap-1 text-[10.5px] text-sand/80">
                        <ClockIcon size={12} />
                        {t.sending}
                      </span>
                    )}
                  </div>
                );
              })}
              {typingNames.length > 0 && (
                <div className="self-start mt-2.5 flex items-center gap-2 text-[11.5px] text-sand" aria-live="polite">
                  <span className="typing-dots rounded-2xl rounded-es-[5px] bg-[#1d3a70] px-2.5 py-2 text-sand">
                    <i />
                    <i />
                    <i />
                  </span>
                  {typingNames.length === 1
                    ? f(t.typingOne, { name: typingNames[0] })
                    : f(t.typingMany, { names: typingNames.join("، ") })}
                </div>
              )}
            </div>
            {offline && (
              <div className="mx-3 mb-1 rounded-xl bg-brick/20 border border-brick/40 px-3 py-1.5 text-[11.5px] text-parchment/90 text-center">
                {t.offlineQueued}
              </div>
            )}
            {picker && (
              <>
                <button
                  type="button"
                  aria-label={t.back}
                  className="absolute inset-0 z-40 bg-lapis-dark/60 cursor-default"
                  onClick={() => setPicker(null)}
                />
                <div
                  role="menu"
                  aria-label={t.react}
                  className={`absolute z-50 flex gap-1 p-1.5 rounded-full bg-parchment shadow-[0_8px_24px_rgb(0_0_0/0.5)] pop ${
                    picker.mine ? "end-3" : "start-3"
                  }`}
                  style={{ top: Math.max(8, picker.top - 56) }}
                >
                  {CHAT_REACTIONS.map((emoji) => {
                    const current = mySeat !== null && messages.find((m) => m.id === picker.id)?.reactions?.[emoji]?.includes(mySeat);
                    return (
                      <button
                        key={emoji}
                        type="button"
                        role="menuitem"
                        className={`w-10 h-10 rounded-full grid place-items-center text-[26px] leading-none active:scale-90 transition ${
                          current ? "bg-gold/40" : "hover:bg-black/5"
                        }`}
                        onClick={() => react(picker.id, emoji)}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <form
              className="flex items-center gap-2 px-3 pt-2.5 pb-3"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              {/* Glass capsule: text field with the send button inside it. */}
              <div className="flex-1 min-w-0 flex items-center gap-1.5 h-[50px] rounded-full ps-1.5 pe-1.5 bg-white/[0.07] border border-white/15 backdrop-blur-md focus-within:border-gold/60 focus-within:bg-white/[0.09] transition">
                <input
                  ref={inputRef}
                  className="flex-1 min-w-0 h-full bg-transparent px-3 text-base text-parchment placeholder:text-sand/55 outline-none"
                  // Empty: follow the page direction so the placeholder sits at the start; typed: follow the text.
                  dir={draft.trim() ? "auto" : dir}
                  value={draft}
                  onChange={(e) => typed(e.target.value)}
                  onBlur={stopTyping}
                  placeholder={t.chatPlaceholder}
                  maxLength={CHAT_MAX_LENGTH}
                  enterKeyHint="send"
                  autoComplete="off"
                />
                <button
                  type="submit"
                  aria-label={t.send}
                  disabled={!draft.trim() || disabled}
                  className="flex-none w-[38px] h-[38px] rounded-full grid place-items-center text-ink bg-gradient-to-b from-gold-light via-gold to-gold-dark shadow-[0_2px_8px_rgb(0_0_0/0.35)] active:scale-90 transition disabled:bg-none disabled:bg-white/10 disabled:text-sand/50 disabled:shadow-none"
                >
                  <SendIcon size={20} className={dir === "rtl" ? "" : "-scale-x-100"} />
                </button>
              </div>
              <button
                type="button"
                className="flex-none w-[50px] h-[50px] rounded-full grid place-items-center text-[26px] leading-none bg-white/[0.07] border border-white/15 backdrop-blur-md hover:bg-white/[0.12] active:scale-90 transition disabled:opacity-40"
                aria-label={LAUGH}
                disabled={disabled}
                onClick={() => {
                  onSend(LAUGH);
                  inputRef.current?.focus();
                }}
              >
                {LAUGH}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
