import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import roomManager from '../src/services/roomManager.js';
import {
  handleStartGame,
  handleMakeMove,
  handleSkipTurn,
  handleSetReady,
  handleSetNotReady
} from '../src/controllers/gameController.js';
import { isValidPosition, isValidCubeKey } from '../src/utils/gameLogic.js';

// Minimal stand-ins for a Socket.IO socket and server that record what was emitted.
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
    to: (target) => ({ emit: (event, payload) => broadcasts.push({ target, event, payload }) })
  };
};

const resetState = () => {
  for (const timeout of roomManager.roomDeletionTimers.values()) clearTimeout(timeout);
  for (const room of roomManager.disconnectedPlayers.values()) {
    for (const entry of Object.values(room)) clearTimeout(entry.timeout);
  }
  roomManager.rooms.clear();
  roomManager.playerRooms.clear();
  roomManager.disconnectedPlayers.clear();
  roomManager.roomDeletionTimers.clear();
};

// Two-player room, game started by the host. Returns sockets and room code.
const startTwoPlayerGame = ({ cubesPerPlayer = 14, winCondition = 4 } = {}) => {
  const host = makeSocket('host');
  const guest = makeSocket('guest');
  const room = roomManager.createRoom(winCondition, 2, cubesPerPlayer);
  roomManager.joinRoom(room.code, host.id, 'Host');
  roomManager.joinRoom(room.code, guest.id, 'Guest');
  handleStartGame(host, makeIo(), { roomCode: room.code });
  assert.equal(roomManager.getRoom(room.code).started, true);
  return { host, guest, roomCode: room.code, io: makeIo() };
};

beforeEach(resetState);

test('isValidPosition accepts only integer squares inside the 20x20 board', () => {
  assert.equal(isValidPosition(0, 0), true);
  assert.equal(isValidPosition(19, 19), true);
  assert.equal(isValidPosition(20, 0), false);
  assert.equal(isValidPosition(-1, 5), false);
  assert.equal(isValidPosition(1.5, 2), false);
  assert.equal(isValidPosition('3', 4), false);
  assert.equal(isValidPosition(undefined, 4), false);
});

test('isValidCubeKey rejects malformed or off-board keys', () => {
  assert.equal(isValidCubeKey('3,4'), true);
  assert.equal(isValidCubeKey('20,4'), false);
  assert.equal(isValidCubeKey('-1,4'), false);
  assert.equal(isValidCubeKey('a,b'), false);
  assert.equal(isValidCubeKey(34), false);
});

test("other players cannot place on player 1's cube (stored as 0)", () => {
  const { host, guest, roomCode, io } = startTwoPlayerGame();
  handleMakeMove(host, io, { roomCode, row: 10, col: 10 });
  assert.equal(roomManager.getRoom(roomCode).gameState.board['10,10'], 0);

  handleMakeMove(guest, io, { roomCode, row: 10, col: 10 });
  assert.equal(guest.last().event, 'invalidMove');
  assert.equal(guest.last().payload.message, 'Square already occupied');
  assert.equal(roomManager.getRoom(roomCode).gameState.board['10,10'], 0);
  assert.equal(roomManager.getRoom(roomCode).gameState.currentPlayer, 1);
});

test("in the movement phase a cube cannot be moved onto player 1's cube", () => {
  const { host, guest, roomCode, io } = startTwoPlayerGame({ cubesPerPlayer: 2 });
  // Line of four along row 10: host, guest, host, guest
  handleMakeMove(host, io, { roomCode, row: 10, col: 10 });
  handleMakeMove(guest, io, { roomCode, row: 10, col: 11 });
  handleMakeMove(host, io, { roomCode, row: 10, col: 12 });
  handleMakeMove(guest, io, { roomCode, row: 10, col: 13 });
  const state = roomManager.getRoom(roomCode).gameState;
  assert.equal(state.players[0].cubesLeft, 0);

  // Host's turn: skip so the guest can try to move onto a host cube
  handleSkipTurn(host, io, { roomCode });
  handleMakeMove(guest, io, { roomCode, row: 10, col: 10, selectedCube: '10,13' });
  assert.equal(guest.last().event, 'invalidMove');
  assert.equal(guest.last().payload.message, 'Cannot move to occupied square');
  assert.equal(state.board['10,10'], 0);
});

test("selecting player 1's cube as another player is reported as not your cube", () => {
  const { host, guest, roomCode, io } = startTwoPlayerGame({ cubesPerPlayer: 1 });
  handleMakeMove(host, io, { roomCode, row: 10, col: 10 });
  handleMakeMove(guest, io, { roomCode, row: 10, col: 11 });
  handleSkipTurn(host, io, { roomCode });
  handleMakeMove(guest, io, { roomCode, row: 10, col: 10 });
  assert.equal(guest.last().payload.message, "That's not your cube!");
});

test('moves and skips are rejected after the game is won', () => {
  const { host, guest, roomCode, io } = startTwoPlayerGame({ winCondition: 4 });
  // Host builds row 10, guest builds row 11 beneath it
  for (let c = 0; c < 3; c++) {
    handleMakeMove(host, io, { roomCode, row: 10, col: 10 + c });
    handleMakeMove(guest, io, { roomCode, row: 11, col: 10 + c });
  }
  handleMakeMove(host, io, { roomCode, row: 10, col: 13 });
  const state = roomManager.getRoom(roomCode).gameState;
  assert.equal(state.winner.name, 'Host');
  const boardSize = Object.keys(state.board).length;

  handleMakeMove(host, io, { roomCode, row: 10, col: 14 });
  assert.equal(host.last().payload.message, 'Game is over');
  handleMakeMove(guest, io, { roomCode, row: 11, col: 13 });
  assert.equal(guest.last().payload.message, 'Game is over');
  handleSkipTurn(host, io, { roomCode });
  assert.equal(host.last().payload.message, 'Game is over');
  assert.equal(Object.keys(state.board).length, boardSize);
});

test('off-board and non-numeric coordinates are rejected', () => {
  const { host, roomCode, io } = startTwoPlayerGame();
  for (const [row, col] of [[20, 0], [-1, 0], [0, 25], ['5', 5], [null, 1], [2.5, 3]]) {
    handleMakeMove(host, io, { roomCode, row, col });
    assert.equal(host.last().event, 'invalidMove');
    assert.equal(host.last().payload.message, 'That square is not on the board');
  }
  assert.deepEqual(roomManager.getRoom(roomCode).gameState.board, {});
});

test('a malformed selectedCube is rejected', () => {
  const { host, guest, roomCode, io } = startTwoPlayerGame({ cubesPerPlayer: 1 });
  handleMakeMove(host, io, { roomCode, row: 10, col: 10 });
  handleMakeMove(guest, io, { roomCode, row: 10, col: 11 });
  handleMakeMove(host, io, { roomCode, row: 9, col: 11, selectedCube: { toString: () => '10,10' } });
  assert.equal(host.last().payload.message, 'Selected cube is no longer valid');
});

test('only the host can start the game', () => {
  const host = makeSocket('host');
  const guest = makeSocket('guest');
  const room = roomManager.createRoom(4, 2, 14);
  roomManager.joinRoom(room.code, host.id, 'Host');
  roomManager.joinRoom(room.code, guest.id, 'Guest');

  handleStartGame(guest, makeIo(), { roomCode: room.code });
  assert.equal(guest.last().payload.message, 'Only the host can start the game');
  assert.equal(roomManager.getRoom(room.code).started, false);

  const stranger = makeSocket('stranger');
  handleStartGame(stranger, makeIo(), { roomCode: room.code });
  assert.equal(roomManager.getRoom(room.code).started, false);

  handleStartGame(host, makeIo(), { roomCode: room.code });
  assert.equal(roomManager.getRoom(room.code).started, true);
});

test('ready state uses the sender slot, not the slot in the message', () => {
  const host = makeSocket('host');
  const guest = makeSocket('guest');
  const room = roomManager.createRoom(4, 3, 14);
  roomManager.joinRoom(room.code, host.id, 'Host');
  roomManager.joinRoom(room.code, guest.id, 'Guest');
  const io = makeIo();

  // Guest claims to be slot 0; only the guest (slot 1) becomes ready
  handleSetReady(guest, io, { roomCode: room.code, playerSlot: 0 });
  const players = roomManager.getRoom(room.code).players;
  assert.equal(players[0].ready, false);
  assert.equal(players[1].ready, true);
  assert.deepEqual(io.broadcasts.at(-1).payload, { playerSlot: 1 });

  handleSetNotReady(guest, io, { roomCode: room.code, playerSlot: 0 });
  assert.equal(players[1].ready, false);

  const stranger = makeSocket('stranger');
  handleSetReady(stranger, io, { roomCode: room.code, playerSlot: 0 });
  assert.equal(stranger.last().payload.message, 'You are not in this room');
  assert.equal(players[0].ready, false);
});

test('handlers tolerate a missing payload', () => {
  const socket = makeSocket('nobody');
  handleMakeMove(socket, makeIo(), undefined);
  handleStartGame(socket, makeIo(), undefined);
  handleSetReady(socket, makeIo(), undefined);
  assert.equal(socket.emitted.length, 3);
});
