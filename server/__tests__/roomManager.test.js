import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import roomManager, { RoomManager, GRACE_PERIOD_MS } from '../src/services/roomManager.ts';
import { InMemoryRoomStore } from '../src/services/roomStore.ts';
import { createScheduler } from '../src/services/scheduler.ts';

beforeEach(() => roomManager.reset());
afterEach(() => mock.timers.reset());

// A manager with its own store and scheduler, for tests that fake the clock
const freshManager = () => new RoomManager(new InMemoryRoomStore(), createScheduler());

test('reindexes player slots after pre-start leave', () => {
  const room = roomManager.createRoom(4, 3, 14);
  const rcode = room.code;

  roomManager.joinRoom(rcode, 's1', 'A');
  roomManager.joinRoom(rcode, 's2', 'B');
  roomManager.joinRoom(rcode, 's3', 'C');
  assert.equal(room.players.length, 3);

  const leaveResult = roomManager.leaveRoom('s2');
  assert.equal(leaveResult.roomDeleted, false);

  const remaining = leaveResult.room.players;
  assert.deepEqual(remaining.map(p => [p.slot, p.socketId]), [[0, 's1'], [1, 's3']]);
  assert.equal(roomManager.store.roomCodeForSocket('s1'), rcode);
  assert.equal(roomManager.store.roomCodeForSocket('s3'), rcode);
  assert.equal(roomManager.store.roomCodeForSocket('s2'), undefined);
});

test('an empty lobby is kept for the grace period, then deleted', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const manager = freshManager();
  const room = manager.createRoom(4, 2, 14);
  manager.joinRoom(room.code, 'solo', 'Solo');

  const res = manager.leaveRoom('solo');
  assert.equal(res.deletionScheduled, true);
  assert.equal(manager.store.has(room.code), true);

  mock.timers.tick(GRACE_PERIOD_MS - 1);
  assert.equal(manager.store.has(room.code), true);
  mock.timers.tick(1);
  assert.equal(manager.store.has(room.code), false);
});

test('joining an empty lobby cancels its deletion', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const manager = freshManager();
  const room = manager.createRoom(4, 2, 14);
  manager.joinRoom(room.code, 'a', 'A');
  manager.leaveRoom('a');
  manager.joinRoom(room.code, 'b', 'B');

  mock.timers.tick(GRACE_PERIOD_MS * 2);
  assert.equal(manager.store.has(room.code), true);
});

test('a player who reconnects in time keeps their seat', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const manager = freshManager();
  const room = manager.createRoom(4, 3, 14);
  ['s1', 's2', 's3'].forEach((id, i) => manager.joinRoom(room.code, id, `P${i + 1}`));
  manager.startGame(room.code);

  manager.leaveRoom('s1');
  assert.equal(manager.getDisconnectedPlayerInfo(room.code, 0).socketId, 's1');

  mock.timers.tick(GRACE_PERIOD_MS - 1);
  const result = manager.reconnectPlayer(room.code, 's1-new', 0);
  assert.equal(result.success, true);
  assert.equal(manager.getDisconnectedPlayerInfo(room.code, 0), null);
  assert.equal(manager.store.roomCodeForSocket('s1-new'), room.code);

  // The grace timer was cancelled: nobody is removed later
  const removed = [];
  manager.on('playerRemoved', (e) => removed.push(e));
  mock.timers.tick(GRACE_PERIOD_MS);
  assert.equal(removed.length, 0);
  assert.equal(manager.getRoom(room.code).players.length, 3);
});

test('a player who does not come back is removed after the grace period', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const manager = freshManager();
  const room = manager.createRoom(4, 2, 14);
  manager.joinRoom(room.code, 's1', 'P1');
  manager.joinRoom(room.code, 's2', 'P2');
  manager.startGame(room.code);

  const removed = [];
  manager.on('playerRemoved', (e) => removed.push(e));
  manager.leaveRoom('s2');
  mock.timers.tick(GRACE_PERIOD_MS);

  assert.deepEqual(removed, [{ roomCode: room.code, playerSlot: 1, roomDeleted: false }]);
  assert.deepEqual(manager.getRoom(room.code).players.map(p => p.slot), [0]);
  assert.equal(manager.reconnectPlayer(room.code, 's2-new', 1).success, false);
});

test('the room is deleted with its timers once the last player is removed', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const manager = freshManager();
  const room = manager.createRoom(4, 2, 14);
  manager.joinRoom(room.code, 's1', 'P1');
  manager.joinRoom(room.code, 's2', 'P2');
  manager.startGame(room.code);

  const removed = [];
  manager.on('playerRemoved', (e) => removed.push(e));
  manager.leaveRoom('s1');
  manager.leaveRoom('s2');
  mock.timers.tick(GRACE_PERIOD_MS);

  assert.equal(removed.at(-1).roomDeleted, true);
  assert.equal(manager.store.has(room.code), false);
  assert.equal(manager.scheduler.has(`grace:${room.code}:0`), false);
  assert.equal(manager.scheduler.has(`grace:${room.code}:1`), false);
});

test('cleanupOldRooms drops stale lobbies but keeps started games', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  const manager = freshManager();
  const lobby = manager.createRoom(4, 2, 14);
  manager.joinRoom(lobby.code, 'a', 'A');
  const game = manager.createRoom(4, 2, 14);
  manager.joinRoom(game.code, 'b', 'B');
  manager.joinRoom(game.code, 'c', 'C');
  manager.startGame(game.code);

  mock.timers.tick(2 * 60 * 60 * 1000);
  manager.cleanupOldRooms();
  assert.equal(manager.store.has(lobby.code), false);
  assert.equal(manager.store.roomCodeForSocket('a'), undefined);
  assert.equal(manager.store.has(game.code), true);
});
