// Socket.IO event contracts shared by the server and the client.

import type { CardId, Suit } from "@/game/cards";
import type { GameConfig, PlayerView } from "@/game/engine";

export interface RoomSeat {
  seat: number;
  name: string | null;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface RoomInfo {
  code: string;
  config: GameConfig;
  seats: RoomSeat[];
  started: boolean;
  /** Seat of the receiving client, null for spectators. */
  mySeat: number | null;
}

export type RoomError = "roomNotFound" | "roomFull" | "gameStarted" | "notHost" | "illegal";

export interface ChatMessage {
  id: number;
  seat: number;
  name: string;
  text: string;
  /** Server time, ms since epoch. */
  at: number;
  /** The sender's own id for this message, so a client can match it to its "sending…" copy. */
  clientId?: string;
  /** Emoji reactions: emoji -> seats that reacted with it (one reaction per seat per message). */
  reactions?: Record<string, number[]>;
}

/** Emoji that can be tapped up from the table. */
export const TABLE_EMOTES = ["😂"] as const;

/** Reactions offered on a long press. */
export const CHAT_REACTIONS = ["👍", "👏", "😂", "😮", "😡", "❤️"] as const;

export const CHAT_MAX_LENGTH = 200;
export const CHAT_HISTORY = 60;

/** Chat is offered in every online room (2, 3 and 4 players). */
export function chatEnabled(config: GameConfig): boolean {
  return [2, 3, 4].includes(config.players);
}

export interface ClientToServer {
  "room:create": (
    payload: { playerId: string; name: string; config: GameConfig },
    ack: (res: { ok: true; room: RoomInfo } | { ok: false; error: RoomError }) => void,
  ) => void;
  "room:join": (
    payload: { playerId: string; name: string; code: string },
    ack: (res: { ok: true; room: RoomInfo } | { ok: false; error: RoomError }) => void,
  ) => void;
  "room:start": (payload: { fillWithBots: boolean }) => void;
  "room:leave": () => void;
  /** Does this room still exist, and does this player still have a seat in it? */
  "room:check": (
    payload: { playerId: string; code: string },
    ack: (res: { exists: boolean; hasSeat: boolean; started: boolean }) => void,
  ) => void;
  /**
   * Send a chat message. `clientId` makes retries safe: the same id from the same seat is stored
   * once. The ack says whether the message is in the room ("limit": too many, try again later).
   */
  "chat:send": (
    payload: { text: string; clientId?: string },
    ack?: (res: { ok: true; id: number } | { ok: false; error: "limit" | "notInRoom" | "empty" }) => void,
  ) => void;
  /** The player started or stopped typing in the chat. */
  "chat:typing": (payload: { typing: boolean }) => void;
  /** A quick tap-reaction at the table (Instagram-live style): floats up, not a chat message. */
  "table:emote": (payload: { emoji: string; big?: boolean }) => void;
  /** React to a message; the same emoji again removes it, another emoji replaces it. */
  "chat:react": (payload: { id: number; emoji: string }) => void;
  /**
   * Before the game starts: swap seats a and b (in 4-player rooms this picks the teams).
   * The host may swap any two seats; other players may only move themselves to an empty seat.
   */
  "room:swapSeats": (payload: { a: number; b: number }) => void;
  "game:chooseTrump": (payload: { suit: Suit }) => void;
  "game:discard": (payload: { cards: CardId[] }) => void;
  "game:draw": (payload: { keep: boolean }) => void;
  "game:play": (payload: { card: CardId }) => void;
  "game:nextHand": () => void;
  "game:restart": () => void;
  /** Host: end the game and bring everyone back to the room lobby (between hands or after game end). */
  "room:lobby": () => void;
}

export interface ServerToClient {
  "room:update": (room: RoomInfo) => void;
  "game:state": (view: PlayerView) => void;
  "room:error": (error: RoomError) => void;
  /** Full chat history, sent to a client when it joins or rejoins. */
  "chat:history": (messages: ChatMessage[]) => void;
  "chat:message": (message: ChatMessage) => void;
  "chat:typing": (payload: { seat: number; typing: boolean }) => void;
  "table:emote": (payload: { seat: number; emoji: string; big?: boolean }) => void;
  "chat:reactions": (payload: { id: number; reactions: Record<string, number[]> }) => void;
}
