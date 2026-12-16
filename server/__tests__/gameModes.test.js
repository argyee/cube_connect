import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import roomManager from '../src/services/roomManager.ts';
import {
  handleStartGame,
  handleSetGameMode,
  handleSetTimerEnabled,
  handleVoteRematch,
  handlePlace
} from '../src/controllers/gameController.ts';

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

// A lobby with two ready players; Classic settings are 14 cubes, 5 in a row.
const lobby = () => {
  const host = makeSocket('host');
  const guest = makeSocket('guest');
  const room = roomManager.createRoom(5, 2, 14);
  roomManager.joinRoom(room.code, host.id, 'Host');
  roomManager.joinRoom(room.code, guest.id, 'Guest');
  roomManager.setPlayerReady(room.code, 0);
  roomManager.setPlayerReady(room.code, 1);
  return { host, guest, roomCode: room.code, room, io: makeIo() };
};

beforeEach(() => roomManager.reset());
afterEach(() => mock.timers.reset());

test('rooms start in Classic with the timer off', () => {
  const { room } = lobby();
  assert.equal(room.mode, 'classic');
  assert.equal(room.timerEnabled, false);
});

test('the host picks Blitz: everyone hears it, and the game uses its board, cubes and win line', () => {
  const { host, roomCode, room, io } = lobby();
  handleSetGameMode(host, io, { roomCode, mode: 'blitz' });

  const { settings } = io.lastOf('roomSettingsChanged').payload;
  assert.equal(io.lastOf('roomSettingsChanged').target, roomCode);
  assert.deepEqual(settings, {
    mode: 'blitz', gridSize: 10, cubesPerPlayer: 5, winCondition: 4, turnSeconds: 10, timerLocked: true, timerEnabled: true, arcane: false
  });

  handleStartGame(host, io, { roomCode });
  assert.equal(room.gameState.gridSize, 10);
  assert.equal(room.gameState.winCondition, 4);
  assert.deepEqual(room.gameState.players.map(p => p.cubesLeft), [5, 5]);
  const started = io.lastOf('gameStarted').payload;
  assert.equal(started.settings.mode, 'blitz');
  assert.equal(started.cubesPerPlayer, 5);
  assert.equal(started.timerEnabled, true);
});

test('Blitz turns last 10 seconds and Quick turns 30', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  for (const [mode, seconds] of [['blitz', 10], ['quick', 30]]) {
    roomManager.reset();
    const { host, roomCode, room, io } = lobby();
    handleSetGameMode(host, io, { roomCode, mode });
    handleStartGame(host, io, { roomCode });
    const startedAt = Date.now();
    assert.equal(room.gameState.turnEndsAt, startedAt + seconds * 1000, mode);
    mock.timers.tick(seconds * 1000);
    assert.equal(room.gameState.currentPlayer, 1, `${mode} skips after ${seconds}s`);
  }
});

test('only the host can change the mode', () => {
  const { guest, roomCode, room, io } = lobby();
  handleSetGameMode(guest, io, { roomCode, mode: 'quick' });
  assert.equal(room.mode, 'classic');
  assert.equal(guest.last().event, 'error');
  assert.equal(io.lastOf('roomSettingsChanged'), undefined);
});

test('the mode is fixed once the game starts', () => {
  const { host, roomCode, room, io } = lobby();
  handleStartGame(host, io, { roomCode });
  handleSetGameMode(host, io, { roomCode, mode: 'blitz' });
  assert.equal(room.mode, 'classic');
  assert.equal(host.last().event, 'error');
});

test('Blitz keeps its timer on; Quick lets the host switch it off', () => {
  const { host, roomCode, room, io } = lobby();
  handleSetGameMode(host, io, { roomCode, mode: 'blitz' });
  handleSetTimerEnabled(host, io, { roomCode, enabled: false });
  assert.equal(room.timerEnabled, true);
  assert.equal(host.last().event, 'error');

  handleSetGameMode(host, io, { roomCode, mode: 'quick' });
  handleSetTimerEnabled(host, io, { roomCode, enabled: false });
  assert.equal(room.timerEnabled, false);
});

test('back to Classic restores the room\'s own settings and turns the timer off', () => {
  const { host, roomCode, room, io } = lobby();
  handleSetGameMode(host, io, { roomCode, mode: 'quick' });
  handleSetGameMode(host, io, { roomCode, mode: 'classic' });
  const { settings } = io.lastOf('roomSettingsChanged').payload;
  assert.equal(settings.cubesPerPlayer, 14);
  assert.equal(settings.winCondition, 5);
  assert.equal(settings.gridSize, 20);
  assert.equal(room.timerEnabled, false);
});

test('a Quick rematch keeps the small board and deals 6 cubes again', () => {
  const { host, guest, roomCode, room, io } = lobby();
  handleSetGameMode(host, io, { roomCode, mode: 'quick' });
  handleStartGame(host, io, { roomCode });
  // Host makes 4 in a row while the guest builds alongside
  const moves = [[host, 5, 2], [guest, 6, 2], [host, 5, 3], [guest, 6, 3], [host, 5, 4], [guest, 6, 4], [host, 5, 5]];
  for (const [socket, row, col] of moves) handlePlace(socket, io, { roomCode, row, col });
  assert.equal(room.gameState.winner?.name, 'Host');

  handleVoteRematch(host, io, { roomCode, vote: true });
  handleVoteRematch(guest, io, { roomCode, vote: true });
  assert.equal(room.gameState.winner, null);
  assert.equal(room.gameState.gridSize, 12);
  assert.deepEqual(room.gameState.players.map(p => p.cubesLeft), [6, 6]);
});
