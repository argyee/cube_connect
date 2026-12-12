import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientEvents } from '../src/protocol/events.ts';
import { createRateLimiter, LIMITS } from '../src/protocol/rateLimit.ts';
import { registerHandlers } from '../src/protocol/registerHandlers.ts';

const ok = (event, payload) => clientEvents[event].safeParse(payload);

test('createRoom accepts valid settings and normalises the name', () => {
  const r = ok('createRoom', { winCondition: 4, playerCount: 3, cubesPerPlayer: 14, playerName: '  Argy ' });
  assert.equal(r.success, true);
  assert.equal(r.data.playerName, 'Argy');
  assert.equal(ok('createRoom', { winCondition: 4, playerCount: 3, cubesPerPlayer: 14, playerName: '   ' }).data.playerName, null);
  assert.equal(ok('createRoom', { winCondition: 4, playerCount: 3, cubesPerPlayer: 14 }).data.playerName, null);
});

test('createRoom rejects settings outside the allowed ranges', () => {
  const base = { winCondition: 4, playerCount: 3, cubesPerPlayer: 14, playerName: null };
  for (const bad of [
    { winCondition: 3 }, { winCondition: 7 }, { winCondition: 4.5 },
    { playerCount: 1 }, { playerCount: 7 },
    { cubesPerPlayer: 7 }, { cubesPerPlayer: 21 }, { cubesPerPlayer: '14' },
    { playerName: 'x'.repeat(21) }, { playerName: 42 }
  ]) {
    assert.equal(ok('createRoom', { ...base, ...bad }).success, false, JSON.stringify(bad));
  }
});

test('room codes must be 6 uppercase hex characters', () => {
  assert.equal(ok('startGame', { roomCode: 'A1B2C3' }).success, true);
  for (const roomCode of ['a1b2c3', 'A1B2C', 'A1B2C3D', 'GGGGGG', 123456, undefined]) {
    assert.equal(ok('startGame', { roomCode }).success, false, String(roomCode));
  }
});

test('extra fields are stripped (clients may still send playerSlot to setReady)', () => {
  const r = ok('setReady', { roomCode: 'A1B2C3', playerSlot: 0 });
  assert.deepEqual(r.data, { roomCode: 'A1B2C3' });
});

test('place and move need numeric coordinates; the rules check the bounds', () => {
  assert.equal(ok('place', { roomCode: 'A1B2C3', row: 25, col: -1 }).success, true);
  assert.equal(ok('place', { roomCode: 'A1B2C3', row: '1', col: 1 }).success, false);
  assert.equal(ok('move', { roomCode: 'A1B2C3', from: { row: 1, col: 1 }, to: { row: 1, col: 2 } }).success, true);
  assert.equal(ok('move', { roomCode: 'A1B2C3', from: '1,1', to: { row: 1, col: 2 } }).success, false);
});

test('emotes must come from the shared list', () => {
  assert.equal(ok('sendEmote', { roomCode: 'A1B2C3', emote: '👍' }).success, true);
  assert.equal(ok('sendEmote', { roomCode: 'A1B2C3', emote: '<script>' }).success, false);
  assert.equal(ok('sendEmote', { roomCode: 'A1B2C3', emote: '👍'.repeat(50) }).success, false);
});

test('reconnect and timer payloads are typed', () => {
  assert.equal(ok('reconnect', { roomCode: 'A1B2C3', playerSlot: 2 }).success, true);
  assert.equal(ok('reconnect', { roomCode: 'A1B2C3', playerSlot: 6 }).success, false);
  assert.equal(ok('setTimerEnabled', { roomCode: 'A1B2C3', enabled: 'yes' }).success, false);
});

test('rate limiter allows up to the limit per window, then resets', () => {
  let now = 0;
  const limiter = createRateLimiter({ ...LIMITS, game: { max: 3, windowMs: 1000 } }, () => now);
  assert.deepEqual([1, 2, 3, 4].map(() => limiter.allow('game')), [true, true, true, false]);
  assert.equal(limiter.allow('emote'), true, 'categories are counted separately');
  now = 1000;
  assert.equal(limiter.allow('game'), true);
});

// Fake socket that records listeners and emits
const makeSocket = () => {
  const listeners = {};
  const emitted = [];
  return {
    id: 'sock1',
    emitted,
    on: (event, fn) => { listeners[event] = fn; },
    emit: (event, payload) => emitted.push({ event, payload }),
    fire: (event, ...args) => listeners[event](...args)
  };
};
const quietLogger = { warn: () => {} };

test('registerHandlers passes only parsed data to the handler', () => {
  const socket = makeSocket();
  const calls = [];
  registerHandlers(socket, {
    setReady: { category: 'room', handler: (data) => calls.push(data) }
  }, quietLogger);

  socket.fire('setReady', { roomCode: 'A1B2C3', playerSlot: 4 });
  assert.deepEqual(calls, [{ roomCode: 'A1B2C3' }]);

  socket.fire('setReady', { roomCode: 'nope' });
  assert.equal(calls.length, 1);
  assert.equal(socket.emitted.at(-1).event, 'error');
  assert.equal(socket.emitted.at(-1).payload.code, 'INVALID_PAYLOAD');

  socket.fire('setReady');
  assert.equal(calls.length, 1);
});

test('registerHandlers rejects game actions with invalidMove and answers callbacks', () => {
  const socket = makeSocket();
  let callbackError;
  registerHandlers(socket, {
    place: { category: 'game', rejectWith: 'invalidMove', handler: () => assert.fail('should not run') },
    joinRoom: { category: 'room', handler: () => assert.fail('should not run') }
  }, quietLogger);

  socket.fire('place', { roomCode: 'A1B2C3', row: 'x', col: 1 });
  assert.equal(socket.emitted.at(-1).event, 'invalidMove');

  socket.fire('joinRoom', { roomCode: 'bad' }, (err) => { callbackError = err; });
  assert.equal(typeof callbackError, 'string');
});

test('registerHandlers enforces rate limits, silently for cursors', () => {
  const socket = makeSocket();
  let cursorCalls = 0;
  let placeCalls = 0;
  registerHandlers(socket, {
    cursorMove: { category: 'cursor', silentWhenLimited: true, handler: () => cursorCalls++ },
    place: { category: 'game', rejectWith: 'invalidMove', handler: () => placeCalls++ }
  }, quietLogger);

  for (let i = 0; i < LIMITS.cursor.max + 20; i++) socket.fire('cursorMove', { roomCode: 'A1B2C3', row: 1, col: 1 });
  assert.equal(cursorCalls, LIMITS.cursor.max);
  assert.equal(socket.emitted.length, 0, 'no reply when cursor updates are dropped');

  for (let i = 0; i < LIMITS.game.max + 1; i++) socket.fire('place', { roomCode: 'A1B2C3', row: 1, col: 1 });
  assert.equal(placeCalls, LIMITS.game.max);
  assert.equal(socket.emitted.at(-1).payload.code, 'RATE_LIMITED');
});
