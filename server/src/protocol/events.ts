/**
 * The socket contract: one Zod schema per client-to-server event. Every
 * inbound message is parsed with its schema before a handler sees it, so
 * handlers only ever get well-formed data. Game rules (whose turn, is the
 * square free, ...) are still checked by the shared rules, not here.
 */
import { z } from 'zod';
import {
  MIN_PLAYERS,
  MAX_PLAYERS,
  MIN_CUBES_PER_PLAYER,
  MAX_CUBES_PER_PLAYER,
  MIN_WIN_CONDITION,
  MAX_WIN_CONDITION,
  MAX_NAME_LENGTH,
  ROOM_CODE_PATTERN,
  EMOTES,
  PRESENCE_KINDS
} from '../../../shared/protocol/limits.ts';
import { GAME_MODE_IDS } from '../../../shared/rules/modes.ts';

const roomCode = z.string().regex(ROOM_CODE_PATTERN, 'Invalid room code');

// Names are trimmed; an empty name means "use the default".
const playerName = z
  .string()
  .trim()
  .max(MAX_NAME_LENGTH, `Names can be at most ${MAX_NAME_LENGTH} characters`)
  .transform(name => (name === '' ? null : name))
  .nullish()
  .transform(name => name ?? null);

// Coordinates only need to be numbers here: the rules reply with a clear
// OFF_BOARD error for squares outside the board.
const position = z.object({ row: z.number(), col: z.number() });

const inRoom = z.object({ roomCode });

export const clientEvents = {
  createRoom: z.object({
    winCondition: z.number().int().min(MIN_WIN_CONDITION).max(MAX_WIN_CONDITION),
    playerCount: z.number().int().min(MIN_PLAYERS).max(MAX_PLAYERS),
    cubesPerPlayer: z.number().int().min(MIN_CUBES_PER_PLAYER).max(MAX_CUBES_PER_PLAYER),
    playerName
  }),
  joinRoom: z.object({ roomCode, playerName }),
  leaveRoom: z.unknown(),
  reconnect: z.object({ roomCode, playerSlot: z.number().int().min(0).max(MAX_PLAYERS - 1) }),
  startGame: inRoom,
  setReady: inRoom,
  setNotReady: inRoom,
  setTimerEnabled: z.object({ roomCode, enabled: z.boolean() }),
  setGameMode: z.object({ roomCode, mode: z.enum(GAME_MODE_IDS) }),
  setArcane: z.object({ roomCode, enabled: z.boolean() }),
  place: z.object({ roomCode, row: z.number(), col: z.number() }),
  move: z.object({ roomCode, from: position, to: position }),
  skipTurn: inRoom,
  // Arcane: cast the card at this index in your hand; the rules check the rest
  castSpell: z.object({ roomCode, card: z.number().int().min(0).max(9), target: position.optional() }),
  voteRematch: z.object({ roomCode, vote: z.boolean() }),
  cursorMove: z.object({
    roomCode,
    row: z.number().int().min(0).max(99),
    col: z.number().int().min(0).max(99)
  }),
  sendEmote: z.object({ roomCode, emote: z.enum(EMOTES) }),
  // A null square clears a selection or drag
  presence: z.object({
    roomCode,
    kind: z.enum(PRESENCE_KINDS),
    row: z.number().int().min(0).max(99).nullable(),
    col: z.number().int().min(0).max(99).nullable()
  })
} as const;

export type ClientEventName = keyof typeof clientEvents;
/** What a handler receives, after parsing (names trimmed, defaults filled in). */
export type ClientEventPayload<E extends ClientEventName> = z.output<(typeof clientEvents)[E]>;
/** What a client may send. */
export type ClientEventInput<E extends ClientEventName> = z.input<(typeof clientEvents)[E]>;
