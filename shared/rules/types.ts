/**
 * Types for the game state and actions. These describe exactly what the
 * server stores and broadcasts, so the client can rely on them too.
 */

import type { ArcaneState, SpellId } from './spells.ts';

/** "row,col", e.g. "10,4". */
export type CubeKey = string;

/** Maps occupied squares to the id of the player who owns the cube. */
export type Board = Record<CubeKey, number>;

export interface Position {
  row: number;
  col: number;
}

export interface Player {
  /** Same as the player's index in `players` (player 1 is 0). */
  id: number;
  name: string;
  color: string;
  cubesLeft: number;
  /** Set once a player has left for good; the turn order skips them. */
  out?: boolean;
}

/** One entry in the move history: a cube placed, or moved from (fromRow, fromCol). */
export type MoveRecord =
  | { type: 'place'; playerId: number; row: number; col: number }
  | { type: 'move'; playerId: number; row: number; col: number; fromRow: number; fromCol: number }
  | { type: 'cast'; playerId: number; spell: SpellId; row?: number; col?: number };

export interface GameState {
  board: Board;
  players: Player[];
  currentPlayer: number;
  winCondition: number;
  winner: Player | null;
  winningLine: CubeKey[];
  gridSize?: number;
  /** Who took the first turn; a rematch starts with the next player. */
  firstPlayer?: number;
  /** Online games only: turn deadline on the server clock (ms), or null. */
  turnEndsAt?: number | null;
  /** Every place and move so far, oldest first. */
  moves?: MoveRecord[];
  /** Online games only: when the game started, on the server clock (ms). */
  startedAt?: number;
  /** Arcane games only: mana, spell cards and cube statuses (see spells.ts). */
  arcane?: ArcaneState | null;
}

export type PlaceAction = { type: 'place'; player: number; row: number; col: number };
export type MoveAction = { type: 'move'; player: number; from: Position; to: Position };
export type SkipAction = { type: 'skip'; player: number };
/** Arcane: cast the card at `card` in your hand, on the cube at `target` if the spell needs one. */
export type CastAction = { type: 'cast'; player: number; card: number; target?: Position };
export type GameAction = PlaceAction | MoveAction | SkipAction | CastAction;

export type RuleErrorCode =
  | 'BAD_ACTION'
  | 'GAME_OVER'
  | 'NOT_YOUR_TURN'
  | 'OFF_BOARD'
  | 'OCCUPIED'
  | 'NOT_TOUCHING'
  | 'NO_CUBES_LEFT'
  | 'STILL_PLACING'
  | 'NO_CUBE'
  | 'NOT_YOUR_CUBE'
  | 'BREAKS_CONNECTIVITY'
  | 'SAME_SQUARE'
  | 'FROZEN'
  | 'NO_SPELLS'
  | 'NO_CARD'
  | 'ALREADY_CAST'
  | 'NO_MANA'
  | 'COOLDOWN'
  | 'NEEDS_TARGET'
  | 'NOT_ENEMY'
  | 'WARDED';

export interface RuleError {
  code: RuleErrorCode;
  message: string;
}

export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; error: RuleError };
