/**
 * Server-owned turn timer. When a room has the timer enabled, each turn gets a
 * deadline (`gameState.turnEndsAt`, server clock, ms). When it passes, the
 * server skips the turn itself, so a player who walks away can't stall the game.
 */
import { scheduler as defaultScheduler, type Scheduler } from './scheduler.ts';
import { getGameMode, DEFAULT_TURN_SECONDS } from '../../../shared/rules/index.ts';
import type { Room } from '../types.ts';

/** Classic's turn length; Quick and Blitz are shorter (see shared/rules/modes.ts). */
export const TURN_SECONDS = DEFAULT_TURN_SECONDS;

const turnKey = (roomCode: string) => `turn:${roomCode}`;

export const clearTurnTimer = (roomCode: string, scheduler: Scheduler = defaultScheduler) => {
  scheduler.cancel(turnKey(roomCode));
};

/**
 * Restart the countdown for the current turn, or clear it when the timer is
 * off or the game is over. `onExpire` is called with the room code.
 */
export const restartTurnTimer = (
  room: Room,
  onExpire: (roomCode: string) => void,
  now: number = Date.now(),
  scheduler: Scheduler = defaultScheduler
) => {
  clearTurnTimer(room.code, scheduler);
  const gameState = room.gameState;
  if (!gameState) return;

  if (!room.timerEnabled || !room.started || gameState.winner) {
    gameState.turnEndsAt = null;
    return;
  }

  const durationMs = getGameMode(room.mode).turnSeconds * 1000;
  gameState.turnEndsAt = now + durationMs;
  scheduler.schedule(turnKey(room.code), durationMs, () => onExpire(room.code));
};

export const hasTurnTimer = (roomCode: string, scheduler: Scheduler = defaultScheduler) =>
  scheduler.has(turnKey(roomCode));
