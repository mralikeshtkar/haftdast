"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { PlayerView } from "@/game/engine";
import { useI18n } from "@/i18n/context";
import { getSocket } from "@/lib/socket";
import { LAST_ROOM_KEY, getPlayerId, saveString } from "@/lib/storage";
import { useStoredString } from "@/lib/useStored";
import { type ChatMessage, type RoomError, type RoomInfo, chatEnabled } from "@/server/protocol";
import { Chat } from "./Chat";
import { LinkIcon } from "./Icons";
import { Table } from "./Table";

export function OnlineGame({ code }: { code: string }) {
  const { t, f, locale, n: num } = useI18n();
  const router = useRouter();
  const [storedName, setStoredName] = useStoredString("playerName");
  const [draft, setDraft] = useState("");
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [view, setView] = useState<PlayerView | null>(null);
  const [error, setError] = useState<RoomError | null>(null);
  const [connected, setConnected] = useState(false);
  const [fillWithBots, setFillWithBots] = useState(false);
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pickedSeat, setPickedSeat] = useState<number | null>(null);
  const [chatSeen, setChatSeen] = useState({ read: 0, toasted: 0 });

  const name = storedName.trim();
  const ready = name.length > 0;

  // Join (and re-join after reconnects) once we know the player's name.
  useEffect(() => {
    if (!ready) return;
    const socket = getSocket();
    const join = () => {
      setConnected(true);
      setError(null);
      socket.emit("room:join", { playerId: getPlayerId(), name, code }, (res) => {
        if (res.ok) {
          setRoom(res.room);
          saveString(LAST_ROOM_KEY, res.room.code);
        } else {
          setError(res.error);
          if (res.error === "roomNotFound") saveString(LAST_ROOM_KEY, "");
        }
      });
    };
    const onDisconnect = () => setConnected(false);
    const onRoom = (r: RoomInfo) => {
      setRoom(r);
      if (!r.started) setView(null); // back in the lobby: drop the finished game's view
    };
    const onState = (v: PlayerView) => setView(v);
    const onError = (e: RoomError) => {
      // In-game errors (an illegal move, not the host) are transient; only joining errors block the page.
      if (e === "roomNotFound" || e === "roomFull" || e === "gameStarted") setError(e);
    };
    const onHistory = (m: ChatMessage[]) => {
      setMessages(m);
      // History arriving on (re)join counts as already seen.
      const last = m.length ? m[m.length - 1].id : 0;
      setChatSeen((s) => ({ read: Math.max(s.read, last), toasted: Math.max(s.toasted, last) }));
    };
    const onMessage = (m: ChatMessage) =>
      setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m].slice(-100)));

    socket.on("connect", join);
    socket.on("disconnect", onDisconnect);
    socket.on("room:update", onRoom);
    socket.on("game:state", onState);
    socket.on("room:error", onError);
    socket.on("chat:history", onHistory);
    socket.on("chat:message", onMessage);
    if (socket.connected) join();

    return () => {
      socket.off("connect", join);
      socket.off("disconnect", onDisconnect);
      socket.off("room:update", onRoom);
      socket.off("game:state", onState);
      socket.off("room:error", onError);
      socket.off("chat:history", onHistory);
      socket.off("chat:message", onMessage);
    };
  }, [code, name, ready]);

  const leave = () => {
    getSocket().emit("room:leave");
    router.push(`/${locale}`);
  };

  if (!ready) {
    return (
      <Centered>
        <form
          className="panel panel-ornate w-full max-w-sm p-6 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) setStoredName(draft.trim());
          }}
        >
          <h1 className="text-xl font-black text-gold-light text-center">{t.enterName}</h1>
          <p className="text-xs text-sand text-center">
            {t.room}: <span className="font-mono tracking-widest" dir="ltr">{code}</span>
          </p>
          <input
            className="input text-center text-lg"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t.yourName}
            maxLength={16}
            autoFocus
          />
          <button className="btn btn-primary text-lg" type="submit" disabled={!draft.trim()}>
            {t.continueBtn}
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => router.push(`/${locale}`)}>
            {t.back}
          </button>
        </form>
      </Centered>
    );
  }

  if (error) {
    return (
      <Centered>
        <div className="panel w-full max-w-sm p-6 flex flex-col gap-3 text-center">
          <p className="text-lg">{error === "gameStarted" ? t.gameStartedRejoin : (t[error as keyof typeof t] as string)}</p>
          {error === "gameStarted" && (
            <button
              className="btn btn-primary"
              onClick={() => {
                setDraft(name);
                setError(null);
                setStoredName("");
              }}
            >
              {t.changeName}
            </button>
          )}
          <button className="btn btn-ghost" onClick={leave}>
            {t.back}
          </button>
        </div>
      </Centered>
    );
  }

  if (!room) {
    return (
      <Centered>
        <p className="text-sand">{t.connecting}</p>
      </Centered>
    );
  }

  const isHost = room.mySeat !== null && room.seats[room.mySeat]?.isHost;
  const inviteLink = typeof window !== "undefined" ? `${window.location.origin}/${locale}/room/${room.code}` : "";

  const copy = async (what: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(what === "code" ? room.code : inviteLink);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard may be unavailable */
    }
  };

  /** Native share sheet on phones, clipboard elsewhere. */
  const shareLink = async () => {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title: t.appName, text: `${t.room} ${room.code}`, url: inviteLink });
        return;
      } catch {
        /* cancelled or unsupported: fall back to copying */
      }
    }
    copy("link");
  };

  const chat = chatEnabled(room.config) ? (
    <Chat
      messages={messages}
      mySeat={room.mySeat}
      seen={chatSeen}
      onSeen={setChatSeen}
      disabled={!connected}
      onSend={(text) => getSocket().emit("chat:send", { text })}
    />
  ) : null;

  if (room.started && view) {
    const socket = getSocket();
    return (
      <Table
        view={view}
        onPlay={(card) => socket.emit("game:play", { card })}
        onChooseTrump={(suit) => socket.emit("game:chooseTrump", { suit })}
        onDiscard={(cards) => socket.emit("game:discard", { cards })}
        onDraw={(keep) => socket.emit("game:draw", { keep })}
        onNextHand={() => socket.emit("game:nextHand")}
        onRestart={() => socket.emit("room:lobby")}
        restartLabel={t.backToRoom}
        onLeave={leave}
        canAdvance={!!isHost}
        banner={connected ? (copied === "link" ? t.linkCopied : null) : t.disconnected}
        leaveHint={t.leaveConfirmOnline}
        headerExtra={
          <>
            {chat}
            <button className="btn btn-ghost !py-1.5 !px-2 text-xs" onClick={shareLink} aria-label={t.shareLink}>
              <LinkIcon size={18} className="text-gold-light" />
            </button>
          </>
        }
      />
    );
  }

  const humans = room.seats.filter((s) => s.name && !s.isBot).length;

  // Four-player rooms: seats 1 & 3 and 2 & 4 are partners, so moving seats picks the teams.
  const teams = room.config.players === 4;
  const picked = pickedSeat !== null && room.seats[pickedSeat]?.name ? pickedSeat : null;
  const swap = (a: number, b: number) => getSocket().emit("room:swapSeats", { a, b });
  const tapSeat = (seat: number) => {
    const empty = !room.seats[seat].name;
    if (isHost) {
      if (picked === null) {
        if (!empty) setPickedSeat(seat);
        else if (room.mySeat !== null) swap(room.mySeat, seat);
      } else {
        if (picked !== seat) swap(picked, seat);
        setPickedSeat(null);
      }
    } else if (empty && room.mySeat !== null) {
      swap(room.mySeat, seat);
    }
  };

  const seatRow = (s: RoomInfo["seats"][number]) => {
    const empty = !s.name;
    const clickable = teams && connected && (isHost || (empty && room.mySeat !== null));
    const content = (
      <>
        <span
          className={`w-8 h-8 rounded-full grid place-items-center font-bold ${
            s.name ? "bg-gold text-ink" : "bg-white/10 text-muted"
          }`}
        >
          {s.name ? s.name.slice(0, 1).toUpperCase() : num(s.seat + 1)}
        </span>
        <span className="flex-1 text-start">
          {s.name ?? <span className="text-muted">{fillWithBots ? t.bot : t.emptySeat}</span>}
          {s.seat === room.mySeat && <span className="text-muted text-xs"> ({t.you})</span>}
        </span>
        {s.isHost && <span className="text-xs text-gold">{t.host}</span>}
        {s.name && !s.connected && <span className="text-xs text-red-300">⚠</span>}
        {clickable && empty && (
          <span className="text-xs text-gold-light">{picked !== null ? t.moveHere : t.sitHere}</span>
        )}
      </>
    );
    const cls = `flex items-center gap-3 rounded-xl px-3 py-2 w-full ${
      picked === s.seat ? "bg-gold/25 ring-2 ring-gold" : "bg-white/5"
    }`;
    return clickable ? (
      <button key={s.seat} type="button" className={`${cls} hover:bg-white/10`} onClick={() => tapSeat(s.seat)}>
        {content}
      </button>
    ) : (
      <div key={s.seat} className={cls}>
        {content}
      </div>
    );
  };
  const canStart = isHost && (fillWithBots || room.seats.every((s) => s.name));

  return (
    <Centered>
      <div className="panel w-full max-w-md p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{t.room}</h1>
          <div className="flex items-center gap-2">
            {chat}
            <button className="btn btn-ghost !py-1 font-mono tracking-[0.3em] text-lg" dir="ltr" onClick={() => copy("code")}>
              {room.code}
              <span className="text-xs tracking-normal text-muted">{copied === "code" ? t.copied : t.copyCode}</span>
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <button className="btn btn-ghost text-sm" onClick={shareLink}>
            <LinkIcon size={16} className="text-gold-light" />
            {copied === "link" ? t.linkCopied : t.copyLink}
          </button>
          <p className="text-xs text-sand/70 text-center">{t.linkHint}</p>
        </div>
        <p className="text-sm text-muted">
          {num(room.config.players)} {t.players} · {t.targetScore}: {num(room.config.targetScore)}
        </p>

        {teams ? (
          <div className="flex flex-col gap-3">
            {[0, 1].map((team) => (
              <div key={team} className="rounded-2xl border border-gold/30 p-2 flex flex-col gap-2">
                <span className="text-xs font-bold text-gold-light px-1">{f(t.teamN, { n: num(team + 1) })}</span>
                {[team, team + 2].map((i) => seatRow(room.seats[i]))}
              </div>
            ))}
            <p className="text-xs text-sand/70 text-center">{isHost ? t.teamsHintHost : t.teamsHint}</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">{room.seats.map((s) => seatRow(s))}</ul>
        )}

        {isHost ? (
          <>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={fillWithBots}
                onChange={(e) => setFillWithBots(e.target.checked)}
                className="accent-gold w-4 h-4"
              />
              {t.fillWithBots}
            </label>
            <button
              className="btn btn-primary text-lg"
              disabled={!canStart || !connected}
              onClick={() => getSocket().emit("room:start", { fillWithBots })}
            >
              {t.startGame}
            </button>
          </>
        ) : (
          <p className="text-sm text-muted text-center">
            {humans < room.config.players ? t.waitingForPlayers : t.onlyHostCanStart}
          </p>
        )}
        {!connected && <p className="text-sm text-red-300 text-center">{t.disconnected}</p>}
        <button className="btn btn-ghost" onClick={leave}>
          {t.leave}
        </button>
        <p className="text-xs text-muted">{f(t.rulesText[room.config.players], {})}</p>
      </div>
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex-1 flex items-center justify-center p-4">{children}</div>;
}
