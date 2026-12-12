/**
 * Server-owned turn timer. When a room has the timer enabled, each turn gets a
 * deadline (`gameState.turnEndsAt`, server clock, ms). When it passes, the
 * server skips the turn itself, so a player who walks away can't stall the game.
 */

export const TURN_SECONDS = 60;

const timers = new Map(); // roomCode -> timeout

export const clearTurnTimer = (roomCode) => {
  const timeout = timers.get(roomCode);
  if (timeout) {
    clearTimeout(timeout);
    timers.delete(roomCode);
  }
};

/**
 * Restart the countdown for the current turn, or clear it when the timer is
 * off or the game is over. `onExpire` is called with the room code.
 */
export const restartTurnTimer = (room, onExpire, now = Date.now()) => {
  clearTurnTimer(room.code);
  const gameState = room.gameState;
  if (!gameState) return;

  if (!room.timerEnabled || !room.started || gameState.winner) {
    gameState.turnEndsAt = null;
    return;
  }

  const durationMs = TURN_SECONDS * 1000;
  gameState.turnEndsAt = now + durationMs;
  const timeout = setTimeout(() => {
    timers.delete(room.code);
    onExpire(room.code);
  }, durationMs);
  // Don't keep the process alive just for a turn timer
  timeout.unref?.();
  timers.set(room.code, timeout);
};

export const hasTurnTimer = (roomCode) => timers.has(roomCode);
