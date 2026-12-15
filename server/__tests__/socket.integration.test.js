// End-to-end tests: a real server on a random port, real Socket.IO clients.
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createGameServer } from '../src/app.ts';
import roomManager from '../src/services/roomManager.ts';

let server;
let url;
const clients = [];

before(async () => {
  server = createGameServer();
  await new Promise((resolve) => server.httpServer.listen(0, resolve));
  url = `http://localhost:${server.httpServer.address().port}`;
});

after(async () => {
  await server.close();
});

afterEach(() => {
  for (const client of clients.splice(0)) client.disconnect();
  roomManager.reset();
});

const newClient = async () => {
  const client = connect(url, { transports: ['websocket'], forceNew: true, reconnection: false });
  clients.push(client);
  await new Promise((resolve, reject) => {
    client.once('connect', resolve);
    client.once('connect_error', reject);
  });
  return client;
};

// Resolves with the next payload of `event`; fails the test after a second.
const next = (client, event) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), 1000);
    client.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

// Host creates a two-player room, guest joins, host starts.
const startTwoPlayerGame = async () => {
  const host = await newClient();
  const guest = await newClient();

  const joinedHost = next(host, 'roomJoined');
  host.emit('createRoom', { winCondition: 4, playerCount: 2, cubesPerPlayer: 14, playerName: ' Host ' });
  const { roomCode, playerSlot: hostSlot, players } = await joinedHost;
  assert.equal(hostSlot, 0);
  assert.equal(players[0].name, 'Host');

  const guestJoined = next(guest, 'roomJoined');
  const hostSeesGuest = next(host, 'playerJoined');
  const ack = await guest.emitWithAck('joinRoom', { roomCode, playerName: 'Guest' });
  assert.deepEqual(ack, null); // (error) only: first ack argument
  assert.equal((await guestJoined).playerSlot, 1);
  assert.equal((await hostSeesGuest).players.length, 2);

  const guestSeesReady = next(guest, 'playerReady');
  host.emit('setReady', { roomCode });
  await guestSeesReady;
  const hostSeesReady = next(host, 'playerReady');
  guest.emit('setReady', { roomCode });
  await hostSeesReady;

  const hostStarted = next(host, 'gameStarted');
  const guestStarted = next(guest, 'gameStarted');
  host.emit('startGame', { roomCode });
  const [h, g] = await Promise.all([hostStarted, guestStarted]);
  assert.equal(h.playerSlot, 0);
  assert.equal(g.playerSlot, 1);
  assert.equal(h.gameState.currentPlayer, 0);

  return { host, guest, roomCode };
};

test('health check reports active rooms', async () => {
  await startTwoPlayerGame();
  const res = await fetch(`${url}/health`);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.activeRooms, 1);
});

test('the unused client log endpoint is gone', async () => {
  const res = await fetch(`${url}/api/logs`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
  assert.equal(res.status, 404);
});

test('create, join and start a game; only the host can start', async () => {
  const host = await newClient();
  const guest = await newClient();
  const joined = next(host, 'roomJoined');
  host.emit('createRoom', { winCondition: 4, playerCount: 2, cubesPerPlayer: 14 });
  const { roomCode } = await joined;
  await guest.emitWithAck('joinRoom', { roomCode, playerName: 'Guest' });

  const rejected = next(guest, 'error');
  guest.emit('startGame', { roomCode });
  assert.equal((await rejected).message, 'Only the host can start the game');

  // The host isn't ready yet
  const notReady = next(host, 'error');
  host.emit('startGame', { roomCode });
  assert.equal((await notReady).message, 'Everyone must be ready to start');
});

test('moves are applied by the server and broadcast to everyone', async () => {
  const { host, guest, roomCode } = await startTwoPlayerGame();

  const seenByGuest = next(guest, 'gameStateUpdate');
  host.emit('place', { roomCode, row: 10, col: 10 });
  const { gameState, serverTime } = await seenByGuest;
  assert.equal(gameState.board['10,10'], 0);
  assert.equal(gameState.currentPlayer, 1);
  assert.equal(typeof serverTime, 'number');

  // Out of turn: rejected for the sender only
  const notYourTurn = next(host, 'invalidMove');
  host.emit('place', { roomCode, row: 10, col: 11 });
  assert.equal((await notYourTurn).code, 'NOT_YOUR_TURN');

  // Malformed: stopped by the schema before the rules run
  const invalid = next(guest, 'invalidMove');
  guest.emit('place', { roomCode, row: 'ten' });
  assert.equal((await invalid).code, 'INVALID_PAYLOAD');

  const seenByHost = next(host, 'gameStateUpdate');
  guest.emit('place', { roomCode, row: 10, col: 11 });
  const latest = (await seenByHost).gameState;
  assert.equal(latest.board['10,11'], 1);

  // The server keeps the history and the start time, so a refresh can restore them
  assert.deepEqual(latest.moves, [
    { type: 'place', playerId: 0, row: 10, col: 10 },
    { type: 'place', playerId: 1, row: 10, col: 11 }
  ]);
  assert.equal(typeof latest.startedAt, 'number');
});

test('a player who drops can reconnect to the same seat and keep playing', async () => {
  const { host, guest, roomCode } = await startTwoPlayerGame();

  const placed = next(guest, 'gameStateUpdate');
  host.emit('place', { roomCode, row: 10, col: 10 });
  await placed;

  const hostSeesLeave = next(host, 'playerLeft');
  guest.disconnect();
  await hostSeesLeave;
  assert.ok(roomManager.getDisconnectedPlayerInfo(roomCode, 1));

  const rejoined = await newClient();
  const restored = next(rejoined, 'gameStarted');
  const hostSeesReturn = next(host, 'playerReconnected');
  const ack = await rejoined.emitWithAck('reconnect', { roomCode, playerSlot: 1 });
  assert.equal(ack, null);
  const state = await restored;
  assert.equal(state.playerSlot, 1);
  assert.equal(state.gameState.board['10,10'], 0);
  assert.equal(state.gameState.currentPlayer, 1);
  assert.equal((await hostSeesReturn).playerSlot, 1);

  const seenByHost = next(host, 'gameStateUpdate');
  rejoined.emit('place', { roomCode, row: 10, col: 11 });
  assert.equal((await seenByHost).gameState.board['10,11'], 1);
});

test('reconnecting to a seat nobody left is refused', async () => {
  const { roomCode } = await startTwoPlayerGame();
  const stranger = await newClient();
  const ack = await stranger.emitWithAck('reconnect', { roomCode, playerSlot: 1 });
  assert.equal(ack, 'No disconnected player found for this slot');
});

// Host wins with four in a row: host on row 10, guest on row 11.
const playToWin = async ({ host, guest, roomCode }) => {
  const moves = [
    [host, 10, 10], [guest, 11, 10], [host, 10, 11], [guest, 11, 11], [host, 10, 12], [guest, 11, 12], [host, 10, 13]
  ];
  let last;
  for (const [client, row, col] of moves) {
    const update = next(host, 'gameStateUpdate');
    client.emit('place', { roomCode, row, col });
    last = await update;
  }
  assert.equal(last.gameState.winner.name, 'Host');
  return last.gameState;
};

test('after a win, everyone voting for a rematch starts a new game with the next player first', async () => {
  const game = await startTwoPlayerGame();
  const { host, guest, roomCode } = game;
  await playToWin(game);

  const hostSeesVote = next(host, 'rematchVotes');
  const guestSeesVote = next(guest, 'rematchVotes');
  host.emit('voteRematch', { roomCode, vote: true });
  assert.deepEqual(await hostSeesVote, { votes: [0], needed: 2 });
  assert.deepEqual(await guestSeesVote, { votes: [0], needed: 2 });

  const hostRestart = next(host, 'gameStarted');
  const guestRestart = next(guest, 'gameStarted');
  guest.emit('voteRematch', { roomCode, vote: true });
  const [h, g] = await Promise.all([hostRestart, guestRestart]);
  assert.equal(h.roomCode, roomCode);
  assert.equal(h.playerSlot, 0);
  assert.equal(g.playerSlot, 1);
  assert.deepEqual(h.gameState.board, {});
  assert.equal(h.gameState.winner, null);
  assert.equal(h.gameState.currentPlayer, 1, 'the guest goes first this time');
  assert.deepEqual(h.gameState.players.map(p => p.cubesLeft), [14, 14]);

  // The new game is playable, starting with the guest
  const update = next(host, 'gameStateUpdate');
  guest.emit('place', { roomCode, row: 5, col: 5 });
  assert.equal((await update).gameState.board['5,5'], 1);
});

test('a rematch vote can be withdrawn, and needs a finished game', async () => {
  const game = await startTwoPlayerGame();
  const { host, roomCode } = game;

  const tooEarly = next(host, 'error');
  host.emit('voteRematch', { roomCode, vote: true });
  assert.equal((await tooEarly).message, 'The game is still going');

  await playToWin(game);
  const voted = next(host, 'rematchVotes');
  host.emit('voteRematch', { roomCode, vote: true });
  assert.deepEqual((await voted).votes, [0]);
  const withdrawn = next(host, 'rematchVotes');
  host.emit('voteRematch', { roomCode, vote: false });
  assert.deepEqual((await withdrawn).votes, []);
});

test('a player dropping out of a finished game changes who the vote waits for', async () => {
  const game = await startTwoPlayerGame();
  const { host, guest, roomCode } = game;
  await playToWin(game);

  const voted = next(host, 'rematchVotes');
  host.emit('voteRematch', { roomCode, vote: true });
  await voted;

  // Alone in the room: no rematch, the vote now counts only the host
  const afterDrop = next(host, 'rematchVotes');
  guest.disconnect();
  assert.deepEqual(await afterDrop, { votes: [0], needed: 1 });

  // The guest comes back and votes: the rematch starts
  const rejoined = await newClient();
  const backInVote = next(host, 'rematchVotes');
  await rejoined.emitWithAck('reconnect', { roomCode, playerSlot: 1 });
  assert.deepEqual(await backInVote, { votes: [0], needed: 2 });
  const restart = next(host, 'gameStarted');
  rejoined.emit('voteRematch', { roomCode, vote: true });
  assert.equal((await restart).gameState.currentPlayer, 1);
});

test('selections, drag squares and pings reach the other players as grid squares', async () => {
  const { host, guest, roomCode } = await startTwoPlayerGame();
  let hostEchoes = 0;
  host.on('playerPresence', () => hostEchoes++);

  const ping = next(guest, 'playerPresence');
  host.emit('presence', { roomCode, kind: 'ping', row: 3, col: 7 });
  assert.deepEqual(await ping, { playerId: 0, kind: 'ping', row: 3, col: 7 });

  const cleared = next(host, 'playerPresence');
  guest.emit('presence', { roomCode, kind: 'select', row: null, col: null });
  assert.deepEqual(await cleared, { playerId: 1, kind: 'select', row: null, col: null });

  // Half a square counts as no square
  const half = next(guest, 'playerPresence');
  host.emit('presence', { roomCode, kind: 'drag', row: 4, col: null });
  assert.deepEqual(await half, { playerId: 0, kind: 'drag', row: null, col: null });

  assert.equal(hostEchoes, 1, 'the sender does not get its own presence back');
});
