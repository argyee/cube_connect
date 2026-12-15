/**
 * Game modes: presets of room settings the host picks with one tap. They
 * change the board size, cube count, win line and turn timer, never the rules.
 * Classic keeps the settings the host chose when creating the room.
 */
import { GRID_SIZE } from './board.ts';

export const GAME_MODE_IDS = ['classic', 'quick', 'blitz'] as const;
export type GameModeId = (typeof GAME_MODE_IDS)[number];

export interface GameMode {
  id: GameModeId;
  name: string;
  /** One line for the lobby picker. */
  tagline: string;
  gridSize: number;
  /** null: use the room's own setting (Classic). */
  cubesPerPlayer: number | null;
  /** null: use the room's own setting (Classic). */
  winCondition: number | null;
  turnSeconds: number;
  /**
   * optional: off by default, the host can switch it on.
   * on: on by default, the host can switch it off.
   * always: always on (it is the point of the mode).
   */
  timer: 'optional' | 'on' | 'always';
}

export const DEFAULT_MODE: GameModeId = 'classic';
export const DEFAULT_TURN_SECONDS = 60;

export const GAME_MODES: Record<GameModeId, GameMode> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    tagline: 'The full 20×20 game',
    gridSize: GRID_SIZE,
    cubesPerPlayer: null,
    winCondition: null,
    turnSeconds: DEFAULT_TURN_SECONDS,
    timer: 'optional'
  },
  quick: {
    id: 'quick',
    name: 'Quick',
    tagline: '12×12 board, 6 cubes each, 30 s turns',
    gridSize: 12,
    cubesPerPlayer: 6,
    winCondition: 4,
    turnSeconds: 30,
    timer: 'on'
  },
  blitz: {
    id: 'blitz',
    name: 'Blitz',
    tagline: '10×10 board, 5 cubes each, 10 s turns',
    gridSize: 10,
    cubesPerPlayer: 5,
    winCondition: 4,
    turnSeconds: 10,
    timer: 'always'
  }
};

export const isGameModeId = (value: unknown): value is GameModeId =>
  typeof value === 'string' && (GAME_MODE_IDS as readonly string[]).includes(value);

export const getGameMode = (id: unknown): GameMode => GAME_MODES[isGameModeId(id) ? id : DEFAULT_MODE];

/** What a game in this mode is played with. */
export interface ModeSettings {
  mode: GameModeId;
  gridSize: number;
  cubesPerPlayer: number;
  winCondition: number;
  turnSeconds: number;
  /** The host can't switch the timer off in this mode. */
  timerLocked: boolean;
}

/** The mode's preset, falling back to the room's own cube count and win line for Classic. */
export const resolveModeSettings = (
  id: unknown,
  own: { cubesPerPlayer: number; winCondition: number }
): ModeSettings => {
  const mode = getGameMode(id);
  return {
    mode: mode.id,
    gridSize: mode.gridSize,
    cubesPerPlayer: mode.cubesPerPlayer ?? own.cubesPerPlayer,
    winCondition: mode.winCondition ?? own.winCondition,
    turnSeconds: mode.turnSeconds,
    timerLocked: mode.timer === 'always'
  };
};

/** Whether the turn timer starts on when the host picks this mode. */
export const timerOnByDefault = (id: unknown): boolean => getGameMode(id).timer !== 'optional';
