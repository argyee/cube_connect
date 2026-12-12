import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import roomManager from '../src/services/roomManager.js';
import {
  handleStartGame,
  handlePlace,
  handleMove,
  handleSkipTurn,
  handleSetTimerEnabled,
  handlePlayerRemoved
} from '../src/controllers/gameController.js';
import { getNextActivePlayer } from '../../shared/rules/index.js';
import { TURN_SECONDS, hasTurnTimer, clearTurnTimer } from '../src/services/turnTimer.js';

const makeSocket = (id) => {
  const emitted = [];
  return {
    id,
    emitted,
    emit: (event, payload) => emitted.push({ event, payload }),
    join: () => {},
    leave: () => {},
    to: () => ({ emit: () => {} }),
    last: () => emitted[emitted.length - 1]
  };
};

const makeIo = () => {
  const broadcasts = [];
  return {
    broadcasts,
    to: (target) => ({ emit: (event, payload) => broadcasts.push({ target, event, payload }) }),
    lastOf: (event) => broadcasts.filter(b => b.event === event).at(-1)
  };
};

const resetState = () => {
  for (const code of roomManager.rooms.keys()) clearTurnTimer(code);
  for (const timeout of roomManager.roomDeletionTimers.values()) clearTimeout(timeout);
  for (const room of roomManager.disconnectedPlayers.values()) {
    for (const entry of Object.values(room)) clearTimeout(entry.timeout);
  }
  roomManager.rooms.clear();
  roomManager.playerRooms.clear();
  roomManager.disconnectedPlayers.clear();
  roomManager.roomDeletionTimers.clear();
};

// Starts a game with `count` players; sockets[0] is the host.
const startGame = (count, io = makeIo()) => {
  const sockets = Array.from({ length: count }, (_, i) => makeSocket(`p${i}`));
  const room = roomManager.createRoom(4, count, 14);
  sockets.forEach((s, i) => roomManager.joinRoom(room.code, s.id, `P${i + 1}`));
  handleStartGame(sockets[0], io, { roomCode: room.code });
  return { sockets, roomCode: room.code, io, room: roomManager.getRoom(room.code) };
};

// Simulates the end of a player's reconnect grace period.
const removePlayer = (io, roomCode, slot) => {
  const room = roomManager.getRoom(roomCode);
  const socketId = room.players.find(p => p.slot === slot).socketId;
  roomManager.leaveRoom(socketId);
  const entry = roomManager.disconnectedPlayers.get(roomCode)[slot];
  clearTimeout(entry.timeout);
  const listener = (event) => handlePlayerRemoved(io, event);
  roomManager.once('playerRemoved', listener);
  roomManager.removeDisconnectedPlayer(roomCode, slot);
};

beforeEach(resetState);
afterEach(() => {
  mock.timers.reset();
  resetState();
});

test('getNextActivePlayer skips players who are out and wraps around', () => {
  const players = [{}, { out: true }, {}, { out: true }];
  assert.equal(getNextActivePlayer(players, 0), 2);
  assert.equal(getNextActivePlayer(players, 2), 0);
  assert.equal(getNextActivePlayer([{}, { out: true }], 0), 0);
});

test('a removed player is marked out and skipped when it was their turn', () => {
  const { sockets, roomCode, io, room } = startGame(3);
  handlePlace(sockets[0], io, { roomCode, row: 10, col: 10 });
  assert.equal(room.gameState.currentPlayer, 1);

  removePlayer(io, roomCode, 1);

  assert.equal(room.gameState.players[1].out, true);
  assert.equal(room.gameState.currentPlayer, 2);
  assert.equal(io.lastOf('gameStateUpdate').payload.gameState.currentPlayer, 2);
  assert.ok(io.lastOf('playerLeft'));
});

test('turn order keeps skipping a removed player on later turns', () => {
  const { sockets, roomCode, io, room } = startGame(3);
  removePlayer(io, roomCode, 1);
  assert.equal(room.gameState.currentPlayer, 0);

  handlePlace(sockets[0], io, { roomCode, row: 10, col: 10 });
  assert.equal(room.gameState.currentPlayer, 2);
  handlePlace(sockets[2], io, { roomCode, row: 10, col: 11 });
  assert.equal(room.gameState.currentPlayer, 0);
  handleSkipTurn(sockets[0], io, { roomCode });
  assert.equal(room.gameState.currentPlayer, 2);
});

test('the last player remaining wins', () => {
  const { roomCode, io, room } = startGame(2);
  removePlayer(io, roomCode, 1);
  assert.equal(room.gameState.winner.name, 'P1');
  assert.equal(io.lastOf('gameStateUpdate').payload.gameState.winner.name, 'P1');
});

test('the server skips the turn when the timer runs out', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const { sockets, roomCode, io, room } = startGame(3);
  handleSetTimerEnabled(sockets[0], io, { roomCode, enabled: true });

  assert.equal(io.lastOf('timerStateChanged').payload.enabled, true);
  assert.equal(room.gameState.turnEndsAt, 1_000_000 + TURN_SECONDS * 1000);
  assert.equal(room.gameState.currentPlayer, 0);

  mock.timers.tick(TURN_SECONDS * 1000 - 1);
  assert.equal(room.gameState.currentPlayer, 0);
  mock.timers.tick(1);
  assert.equal(room.gameState.currentPlayer, 1);
  assert.equal(room.gameState.turnEndsAt, 1_000_000 + 2 * TURN_SECONDS * 1000);
  const update = io.lastOf('gameStateUpdate').payload;
  assert.equal(update.gameState.currentPlayer, 1);
  assert.equal(typeof update.serverTime, 'number');
});

test('placing and moving both reset the clock', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const { sockets, roomCode, io, room } = startGame(2);
  handleSetTimerEnabled(sockets[0], io, { roomCode, enabled: true });

  mock.timers.tick(30_000);
  handlePlace(sockets[0], io, { roomCode, row: 10, col: 10 });
  assert.equal(room.gameState.currentPlayer, 1);
  assert.equal(room.gameState.turnEndsAt, 30_000 + TURN_SECONDS * 1000);

  // Movement phase: both players out of cubes, player 2 moves their cube
  room.gameState = {
    ...room.gameState,
    board: { ...room.gameState.board, '10,11': 1 },
    players: room.gameState.players.map(p => ({ ...p, cubesLeft: 0 }))
  };
  mock.timers.tick(10_000);
  handleMove(sockets[1], io, { roomCode, from: { row: 10, col: 11 }, to: { row: 11, col: 10 } });
  assert.equal(room.gameState.currentPlayer, 0);
  assert.equal(room.gameState.turnEndsAt, 40_000 + TURN_SECONDS * 1000);
});

test('a rejected action does not reset the clock', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const { sockets, roomCode, io, room } = startGame(2);
  handleSetTimerEnabled(sockets[0], io, { roomCode, enabled: true });
  mock.timers.tick(5_000);
  handlePlace(sockets[0], io, { roomCode, row: 25, col: 0 });
  assert.equal(room.gameState.turnEndsAt, TURN_SECONDS * 1000);
});

test('turning the timer off clears the deadline and stops auto-skips', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const { sockets, roomCode, io, room } = startGame(2);
  handleSetTimerEnabled(sockets[0], io, { roomCode, enabled: true });
  handleSetTimerEnabled(sockets[0], io, { roomCode, enabled: false });

  assert.equal(room.gameState.turnEndsAt, null);
  assert.equal(hasTurnTimer(roomCode), false);
  mock.timers.tick(TURN_SECONDS * 1000 * 2);
  assert.equal(room.gameState.currentPlayer, 0);
});

test('only the host can change the timer', () => {
  const { sockets, roomCode, io, room } = startGame(2);
  handleSetTimerEnabled(sockets[1], io, { roomCode, enabled: true });
  assert.equal(room.timerEnabled, false);
  assert.equal(sockets[1].last().payload.message, 'Only the host can change the timer');
});

test('the timer stops once the game is won', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const { sockets, roomCode, io, room } = startGame(2);
  handleSetTimerEnabled(sockets[0], io, { roomCode, enabled: true });
  for (let c = 0; c < 3; c++) {
    handlePlace(sockets[0], io, { roomCode, row: 10, col: 10 + c });
    handlePlace(sockets[1], io, { roomCode, row: 11, col: 10 + c });
  }
  handlePlace(sockets[0], io, { roomCode, row: 10, col: 13 });
  assert.ok(room.gameState.winner);
  assert.equal(room.gameState.turnEndsAt, null);
  assert.equal(hasTurnTimer(roomCode), false);
});

test('reconnecting players are told whether the timer is on', async () => {
  const { sockets, roomCode, io } = startGame(2);
  handleSetTimerEnabled(sockets[0], io, { roomCode, enabled: true });
  roomManager.leaveRoom(sockets[1].id);

  const { handleReconnect } = await import('../src/controllers/gameController.js');
  const returning = makeSocket('p1-again');
  handleReconnect(returning, io, { roomCode, playerSlot: 1 }, () => {});
  const started = returning.emitted.find(e => e.event === 'gameStarted').payload;
  assert.equal(started.timerEnabled, true);
  assert.equal(typeof started.gameState.turnEndsAt, 'number');
});
