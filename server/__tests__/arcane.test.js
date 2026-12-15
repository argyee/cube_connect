import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import roomManager from '../src/services/roomManager.ts';
import {
  handleStartGame,
  handleSetArcane,
  handleSetGameMode,
  handleSetTimerEnabled,
  handleCastSpell,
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

const lobby = () => {
  const host = makeSocket('host');
  const guest = makeSocket('guest');
  const room = roomManager.createRoom(4, 2, 6);
  roomManager.joinRoom(room.code, host.id, 'Host');
  roomManager.joinRoom(room.code, guest.id, 'Guest');
  roomManager.setPlayerReady(room.code, 0);
  roomManager.setPlayerReady(room.code, 1);
  return { host, guest, roomCode: room.code, room, io: makeIo() };
};

beforeEach(() => roomManager.reset());
afterEach(() => mock.timers.reset());

test('spells are off by default; only the host can switch them on, and any mode keeps them', () => {
  const { host, guest, roomCode, room, io } = lobby();
  assert.equal(room.arcane, false);

  handleSetArcane(guest, io, { roomCode, enabled: true });
  assert.equal(room.arcane, false);
  assert.equal(guest.last().event, 'error');

  handleSetArcane(host, io, { roomCode, enabled: true });
  assert.equal(room.arcane, true);
  assert.equal(io.lastOf('roomSettingsChanged').payload.settings.arcane, true);

  handleSetGameMode(host, io, { roomCode, mode: 'quick' });
  assert.equal(io.lastOf('roomSettingsChanged').payload.settings.arcane, true);
});

test('an Arcane game deals hands, and players never see the deck order or seed', () => {
  const { host, roomCode, room, io } = lobby();
  handleSetArcane(host, io, { roomCode, enabled: true });
  handleStartGame(host, io, { roomCode });

  assert.ok(Array.isArray(room.gameState.arcane.deck), 'the server keeps the deck');
  const started = host.emitted.find(e => e.event === 'gameStarted');
  // sendGameStarted emits through io.to(socketId)
  const sent = started?.payload ?? io.lastOf('gameStarted').payload;
  assert.equal(sent.gameState.arcane.deck, undefined);
  assert.equal(sent.gameState.arcane.rng, undefined);
  assert.equal(sent.gameState.arcane.hands.length, 2);
});

test('casting goes through the rules, is broadcast, and keeps the turn timer running', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const { host, guest, roomCode, room, io } = lobby();
  handleSetArcane(host, io, { roomCode, enabled: true });
  handleSetTimerEnabled(host, io, { roomCode, enabled: true });
  handleStartGame(host, io, { roomCode });
  handlePlace(host, io, { roomCode, row: 5, col: 5 });
  handlePlace(guest, io, { roomCode, row: 5, col: 6 });

  // Give the host a known card and mana
  room.gameState.arcane.hands[0] = ['frost', 'ward', 'haste'];
  room.gameState.arcane.mana[0] = 3;
  const deadline = room.gameState.turnEndsAt;
  mock.timers.tick(5000);

  handleCastSpell(guest, io, { roomCode, card: 0, target: { row: 5, col: 5 } });
  assert.equal(guest.last().event, 'invalidMove');

  handleCastSpell(host, io, { roomCode, card: 0, target: { row: 5, col: 6 } });
  const update = io.lastOf('gameStateUpdate').payload.gameState;
  assert.equal(update.arcane.statuses['5,6'].frozen, 2);
  assert.equal(update.arcane.deck, undefined);
  assert.equal(update.currentPlayer, 0);
  assert.equal(room.gameState.turnEndsAt, deadline, 'a cast does not reset the countdown');
});
