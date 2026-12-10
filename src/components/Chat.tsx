"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/context";
import { ChatIcon } from "./Icons";
import { CHAT_MAX_LENGTH, type ChatMessage } from "@/server/protocol";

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
}

const QUICK_EMOJI = ["👏", "😂", "😮", "😎", "🔥", "😅"];

/** One to three emoji and nothing else: shown large, without a bubble. */
function isEmojiOnly(text: string): boolean {
  const t = text.replace(/\s/g, "");
  if (!t || /[\p{L}\p{N}]/u.test(t)) return false;
  const count = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(t)].length;
  return count <= 3 && /\p{Extended_Pictographic}/u.test(t);
}

/**
 * In-room chat: an inline toggle button (place it wherever it fits) plus a bottom sheet and a
 * short toast for messages that arrive while the sheet is closed.
 */
export function Chat({ messages, mySeat, onSend, disabled, seen, onSeen }: ChatProps) {
  const { t, dir } = useI18n();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  const fresh = open ? [] : messages.filter((m) => m.id > seen.read && m.seat !== mySeat);
  const unread = fresh.length;
  const toast = fresh.length ? fresh[fresh.length - 1] : null;
  const showToast = toast && toast.id > seen.toasted ? toast : null;

  // Hide the toast after a few seconds (the unread badge stays until the sheet is opened).
  useEffect(() => {
    if (!showToast) return;
    const id = setTimeout(() => onSeen({ read: seen.read, toasted: showToast.id }), 4000);
    return () => clearTimeout(id);
  }, [showToast, seen.read, onSeen]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [open, messages.length]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const setSheet = (next: boolean) => {
    setOpen(next);
    onSeen({ read: lastId, toasted: lastId });
  };

  const send = () => {
    const text = draft.trim();
    if (!text || disabled) return;
    onSend(text);
    setDraft("");
  };

  const quick = (text: string) => {
    if (disabled) return;
    onSend(text);
    setSheet(false);
  };

  const time = (at: number) =>
    new Date(at).toLocaleTimeString(dir === "rtl" ? "fa-IR" : "en-GB", { hour: "2-digit", minute: "2-digit" });

  return (
    <>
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
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center" dir={dir}>
          <button
            className="absolute inset-0 bg-lapis-dark/50"
            aria-label={t.back}
            onClick={() => setSheet(false)}
          />
          <div className="relative panel w-full sm:max-w-md h-[60dvh] sm:h-[28rem] flex flex-col !rounded-b-none sm:!rounded-b-2xl pb-[env(safe-area-inset-bottom)]">
            <div className="flex items-center justify-between px-4 py-2 border-b border-white/10">
              <span className="font-bold text-gold-light">{t.chat}</span>
              <button className="btn btn-ghost !py-1 !px-3 text-xs" onClick={() => setSheet(false)}>
                ✕
              </button>
            </div>
            <div ref={listRef} className="flex-1 overflow-y-auto px-3 py-2 flex flex-col gap-2">
              {messages.length === 0 && <p className="text-sm text-sand/70 text-center mt-6">{t.noMessages}</p>}
              {messages.map((m) => {
                const mine = m.seat === mySeat;
                if (isEmojiOnly(m.text)) {
                  return (
                    <div key={m.id} className={`flex flex-col ${mine ? "self-end items-end" : "self-start items-start"}`}>
                      {!mine && <div className="text-[11px] text-gold-light font-bold">{m.name}</div>}
                      <div className="text-4xl leading-tight">{m.text}</div>
                    </div>
                  );
                }
                return (
                  <div
                    key={m.id}
                    className={`max-w-[80%] rounded-2xl px-3 py-1.5 text-sm ${
                      mine ? "self-end bg-gold text-ink" : "self-start bg-white/10"
                    }`}
                  >
                    {!mine && <div className="text-[11px] text-gold-light font-bold">{m.name}</div>}
                    <div className="break-words whitespace-pre-wrap" dir="auto">
                      {m.text}
                    </div>
                    <div className={`text-[10px] mt-0.5 ${mine ? "text-ink/60" : "text-sand/70"}`}>{time(m.at)}</div>
                  </div>
                );
              })}
            </div>
            <div className="border-t border-white/10 px-3 pt-2 flex flex-col gap-2">
              <div className="flex gap-1.5 justify-between">
                {QUICK_EMOJI.map((e) => (
                  <button
                    key={e}
                    type="button"
                    className="flex-1 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-xl disabled:opacity-50"
                    disabled={disabled}
                    onClick={() => quick(e)}
                  >
                    {e}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                {t.quickChat.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="flex-none rounded-full border border-gold/40 px-3 py-1.5 text-xs text-gold-light hover:bg-gold/10 disabled:opacity-50"
                    disabled={disabled}
                    onClick={() => quick(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
            <form
              className="flex gap-2 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <input
                ref={inputRef}
                className="input flex-1"
                dir="auto"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t.chatPlaceholder}
                maxLength={CHAT_MAX_LENGTH}
                enterKeyHint="send"
              />
              <button className="btn btn-primary" type="submit" disabled={!draft.trim() || disabled}>
                {t.send}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
