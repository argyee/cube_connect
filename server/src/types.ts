/**
 * Server-side types: what a room holds, and the typed Socket.IO contract in
 * both directions. Client-to-server payloads come from the Zod schemas in
 * protocol/events.ts, so the types and the runtime checks can't drift apart.
 */
import type { Server, Socket } from 'socket.io';
import type { GameState, GameModeId, ModeSettings } from '../../shared/rules/index.ts';
import type { Emote, PresenceKind } from '../../shared/protocol/limits.ts';
import type { ClientEventName, ClientEventInput } from './protocol/events.ts';

export interface RoomPlayer {
  socketId: string;
  slot: number;
  name: string;
  ready: boolean;
}

/** A player who dropped out of a started game and may still reconnect. */
export interface DisconnectedPlayer {
  socketId: string;
  name: string;
  disconnectTime: number;
}

export interface Room {
  code: string;
  winCondition: number;
  maxPlayers: number;
  cubesPerPlayer: number;
  players: RoomPlayer[];
  gameState: GameState | null;
  started: boolean;
  timerEnabled: boolean;
  /** Preset picked by the host in the lobby; Classic uses the settings above. */
  mode: GameModeId;
  /** Arcane: the host switched spells on for this room. */
  arcane: boolean;
  createdAt: number;
  /** Keyed by slot. Players here keep their slot until their grace period ends. */
  disconnected: Record<number, DisconnectedPlayer>;
  /** After a win: slots of the players who want to play again. */
  rematchVotes: number[];
}

type Ack = (error: string | null, data?: { playerSlot: number }) => void;

export type ClientToServerEvents = {
  [E in ClientEventName]: (payload: ClientEventInput<E>, ack?: Ack) => void;
};

interface RoomInfo {
  roomCode: string;
  maxPlayers: number;
  /** For the current mode (a mode can override the room's own setting). */
  cubesPerPlayer: number;
  settings: RoomSettings;
}

/** The mode and what the game will be played with, plus whether the timer is on. */
export interface RoomSettings extends ModeSettings {
  timerEnabled: boolean;
  arcane: boolean;
}

interface GameStartedPayload extends RoomInfo {
  gameState: GameState;
  playerSlot: number;
  timerEnabled: boolean;
  serverTime: number;
}

interface Rejection {
  message: string;
  code?: string;
}

export interface ServerToClientEvents {
  roomCreated: (payload: RoomInfo) => void;
  roomJoined: (payload: RoomInfo & { playerSlot: number; players: RoomPlayer[]; winCondition: number }) => void;
  playerJoined: (payload: { players: RoomPlayer[] }) => void;
  playerLeft: (payload: { players: RoomPlayer[] }) => void;
  playerReconnected: (payload: { playerSlot: number; players: RoomPlayer[] }) => void;
  playerReady: (payload: { playerSlot: number }) => void;
  playerNotReady: (payload: { playerSlot: number }) => void;
  timerStateChanged: (payload: { enabled: boolean }) => void;
  roomSettingsChanged: (payload: { settings: RoomSettings }) => void;
  gameStarted: (payload: GameStartedPayload) => void;
  gameStateUpdate: (payload: { gameState: GameState; serverTime: number }) => void;
  invalidMove: (payload: Rejection) => void;
  error: (payload: Rejection) => void;
  playerCursorMove: (payload: { playerId: number; row: number; col: number }) => void;
  playerPresence: (payload: { playerId: number; kind: PresenceKind; row: number | null; col: number | null }) => void;
  rematchVotes: (payload: { votes: number[]; needed: number }) => void;
  playerEmote: (payload: { playerId: number; emote: Emote; playerName: string | undefined; timestamp: number }) => void;
}

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents>;
export type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
