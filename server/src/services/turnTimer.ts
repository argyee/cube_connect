/**
 * Server-owned turn timer. When a room has the timer enabled, each turn gets a
 * deadline (`gameState.turnEndsAt`, server clock, ms). When it passes, the
 * server skips the turn itself, so a player who walks away can't stall the game.
 */
import { scheduler as defaultScheduler, type Scheduler } from './scheduler.ts';
import type { Room } from '../types.ts';

export const TURN_SECONDS = 60;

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

  const durationMs = TURN_SECONDS * 1000;
  gameState.turnEndsAt = now + durationMs;
  scheduler.schedule(turnKey(room.code), durationMs, () => onExpire(room.code));
};

export const hasTurnTimer = (roomCode: string, scheduler: Scheduler = defaultScheduler) =>
  scheduler.has(turnKey(roomCode));
