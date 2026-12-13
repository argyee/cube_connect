import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, createRematch, applyAction, removePlayer, getNextActivePlayer, getConnectedComponents } from '../index.ts';

const newGame = (count = 2, { cubesPerPlayer = 14, winCondition = 4 } = {}) =>
  createGame({
    players: Array.from({ length: count }, (_, i) => ({ name: `P${i + 1}`, color: `c${i}` })),
    cubesPerPlayer,
    winCondition
  });

// Apply actions in order, failing the test on the first rejection.
const play = (state, ...actions) =>
  actions.reduce((s, action) => {
    const result = applyAction(s, action);
    assert.ok(result.ok, `${JSON.stringify(action)} rejected: ${result.error?.code}`);
    return result.state;
  }, state);

const place = (player, row, col) => ({ type: 'place', player, row, col });
const move = (player, from, to) => ({ type: 'move', player, from: { row: from[0], col: from[1] }, to: { row: to[0], col: to[1] } });
const skip = (player) => ({ type: 'skip', player });
const rejects = (state, action, code) => {
  const result = applyAction(state, action);
  assert.equal(result.ok, false, `expected ${code}`);
  assert.equal(result.error.code, code);
  assert.equal(typeof result.error.message, 'string');
};

test('createGame sets up players with ids and cubes', () => {
  const s = newGame(3, { cubesPerPlayer: 8, winCondition: 5 });
  assert.deepEqual(s.players.map(p => [p.id, p.name, p.cubesLeft]), [[0, 'P1', 8], [1, 'P2', 8], [2, 'P3', 8]]);
  assert.equal(s.currentPlayer, 0);
  assert.equal(s.winCondition, 5);
  assert.equal(s.winner, null);
  assert.deepEqual(s.board, {});
});

test('placing: first cube anywhere, then must touch, turn rotates, cubes count down', () => {
  let s = play(newGame(3), place(0, 5, 5));
  assert.equal(s.board['5,5'], 0);
  assert.equal(s.players[0].cubesLeft, 13);
  assert.equal(s.currentPlayer, 1);

  rejects(s, place(1, 7, 7), 'NOT_TOUCHING');
  rejects(s, place(1, 6, 6), 'NOT_TOUCHING'); // diagonal doesn't count
  s = play(s, place(1, 5, 6), place(2, 6, 5));
  assert.equal(s.currentPlayer, 0);
});

test("nobody can place on an occupied square, including player 1's", () => {
  const s = play(newGame(), place(0, 5, 5));
  rejects(s, place(1, 5, 5), 'OCCUPIED');
});

test('off-board and malformed coordinates are rejected', () => {
  const s = newGame();
  for (const [r, c] of [[20, 0], [-1, 3], [2.5, 1], ['4', 4], [undefined, 1]]) {
    rejects(s, place(0, r, c), 'OFF_BOARD');
  }
});

test('turn and game-over checks come first', () => {
  const s = newGame();
  rejects(s, place(1, 0, 0), 'NOT_YOUR_TURN');
  rejects(s, skip(1), 'NOT_YOUR_TURN');
  rejects({ ...s, winner: s.players[0] }, place(0, 0, 0), 'GAME_OVER');
  rejects({ ...s, winner: s.players[0] }, skip(0), 'GAME_OVER');
});

test('unknown or missing actions are rejected', () => {
  const s = newGame();
  rejects(s, null, 'BAD_ACTION');
  rejects(s, { type: 'teleport', player: 0 }, 'BAD_ACTION');
  rejects(s, { type: 'move', player: 0, from: '1,1', to: null }, 'BAD_ACTION');
});

test('applyAction never mutates the state it was given', () => {
  const s = newGame();
  const snapshot = JSON.stringify(s);
  play(s, place(0, 5, 5), place(1, 5, 6));
  assert.equal(JSON.stringify(s), snapshot);
});

test('a placement that completes a line wins and stops the game', () => {
  let s = newGame();
  for (let c = 0; c < 3; c++) s = play(s, place(0, 10, 10 + c), place(1, 11, 10 + c));
  s = play(s, place(0, 10, 13));
  assert.equal(s.winner.name, 'P1');
  assert.deepEqual(s.winningLine, ['10,10', '10,11', '10,12', '10,13']);
  assert.equal(s.currentPlayer, 0);
  rejects(s, place(1, 11, 13), 'GAME_OVER');
});

test('you cannot move while you still have cubes, or place once you run out', () => {
  let s = newGame(2, { cubesPerPlayer: 1 });
  rejects(s, move(0, [0, 0], [0, 1]), 'STILL_PLACING');
  s = play(s, place(0, 5, 5), place(1, 5, 6));
  rejects(s, place(0, 5, 7), 'NO_CUBES_LEFT');
});

// Both players out of cubes with this board (row 5): 0 1 0 1, plus a 1 under the first 0
const movementGame = () => {
  let s = newGame(2, { cubesPerPlayer: 3 });
  s = play(s, place(0, 5, 5), place(1, 5, 6), place(0, 5, 7), place(1, 5, 8), place(0, 4, 5), place(1, 6, 5));
  return s;
};

test('moving: a valid move relocates the cube and passes the turn', () => {
  const s = play(movementGame(), move(0, [4, 5], [4, 6]));
  assert.equal(s.board['4,5'], undefined);
  assert.equal(s.board['4,6'], 0);
  assert.equal(s.currentPlayer, 1);
  assert.equal(Object.keys(s.board).length, 6);
});

test("moving: only your own cube, and never onto another cube (player 1's included)", () => {
  const s = movementGame();
  rejects(s, move(0, [5, 6], [3, 5]), 'NOT_YOUR_CUBE');
  rejects(s, move(0, [9, 9], [3, 5]), 'NO_CUBE');
  rejects(s, move(0, [4, 5], [5, 6]), 'OCCUPIED');
  rejects(s, move(0, [4, 5], [4, 5]), 'SAME_SQUARE');
  const p2 = play(s, skip(0));
  rejects(p2, move(1, [5, 8], [5, 5]), 'OCCUPIED');
});

test('moving: cannot lift a cube that holds the group together', () => {
  // (5,7) is player 1's cube between (5,6) and (5,8)
  rejects(movementGame(), move(0, [5, 7], [3, 5]), 'BREAKS_CONNECTIVITY');
});

test('moving: the destination must touch a cube other than the one being moved', () => {
  const s = movementGame();
  rejects(s, move(0, [4, 5], [10, 10]), 'NOT_TOUCHING');
  // (3,5) only touched the lifted cube itself
  rejects(s, move(0, [4, 5], [3, 5]), 'NOT_TOUCHING');
});

test('moving: off-board destinations are rejected', () => {
  rejects(movementGame(), move(0, [4, 5], [4, 20]), 'OFF_BOARD');
});

test('a move that completes a line wins', () => {
  // Player 1 has three in row 5 (cols 5-7) and a spare at (6,5); moving it to (5,8) makes four
  let s = newGame(2, { cubesPerPlayer: 4 });
  s = play(s,
    place(0, 5, 5), place(1, 4, 5),
    place(0, 5, 6), place(1, 4, 6),
    place(0, 5, 7), place(1, 4, 7),
    place(0, 6, 5), place(1, 3, 5)
  );
  s = play(s, move(0, [6, 5], [5, 8]));
  assert.equal(s.winner.id, 0);
  assert.deepEqual(s.winningLine, ['5,5', '5,6', '5,7', '5,8']);
});

test('skip passes the turn and wraps around', () => {
  let s = play(newGame(3), skip(0), skip(1));
  assert.equal(s.currentPlayer, 2);
  s = play(s, skip(2));
  assert.equal(s.currentPlayer, 0);
});

test('getNextActivePlayer skips players who are out', () => {
  const players = [{}, { out: true }, {}, { out: true }];
  assert.equal(getNextActivePlayer(players, 0), 2);
  assert.equal(getNextActivePlayer(players, 2), 0);
  assert.equal(getNextActivePlayer([{}, { out: true }], 0), 0);
});

test('removePlayer: their turn passes on and they are skipped from then on', () => {
  let s = play(newGame(3), place(0, 5, 5));
  s = removePlayer(s, 1);
  assert.equal(s.players[1].out, true);
  assert.equal(s.currentPlayer, 2);
  s = play(s, place(2, 5, 6));
  assert.equal(s.currentPlayer, 0);
  s = play(s, skip(0));
  assert.equal(s.currentPlayer, 2);
  assert.equal(Object.keys(s.board).length, 2);
});

test('removePlayer: when it is not their turn, the turn stays put', () => {
  const s = removePlayer(newGame(3), 2);
  assert.equal(s.currentPlayer, 0);
  assert.equal(s.winner, null);
});

test('removePlayer: the last player remaining wins', () => {
  const s = removePlayer(newGame(2), 0);
  assert.equal(s.winner.id, 1);
  assert.deepEqual(s.winningLine, []);
});

test('removePlayer: no change after the game is over, or for an unknown or already-removed player', () => {
  const won = { ...newGame(3), winner: { id: 0 } };
  assert.equal(removePlayer(won, 1).winner.id, 0);
  const s = newGame(3);
  assert.equal(removePlayer(s, 7), s);
  const once = removePlayer(s, 1);
  assert.equal(removePlayer(once, 1), once);
});

test('a full game on a small board plays out consistently', () => {
  // Random legal play must keep the board connected and cube counts consistent
  let s = newGame(3, { cubesPerPlayer: 5, winCondition: 6 });
  let seed = 7;
  const rand = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let turn = 0; turn < 200 && !s.winner; turn++) {
    const p = s.currentPlayer;
    const candidates = [];
    for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) {
      candidates.push(place(p, r, c));
      for (const key of Object.keys(s.board)) {
        if (s.board[key] === p && rand(30) === 0) {
          const [fr, fc] = key.split(',').map(Number);
          candidates.push(move(p, [fr, fc], [r, c]));
        }
      }
    }
    const legal = candidates.filter(a => applyAction(s, a).ok);
    s = legal.length ? applyAction(s, legal[rand(legal.length)]).state : play(s, skip(p));

    const onBoard = Object.keys(s.board).length;
    const placed = s.players.reduce((sum, pl) => sum + (5 - pl.cubesLeft), 0);
    assert.equal(onBoard, placed, 'every placed cube is on the board');
    assert.ok(getConnectedComponents(s.board).length <= 1, 'board stays connected');
  }
});

test('createRematch clears the board, refills cubes and passes the first turn on', () => {
  let state = newGame(3);
  state = applyAction(state, { type: 'place', player: 0, row: 10, col: 10 }).state;
  state = applyAction(state, { type: 'place', player: 1, row: 10, col: 11 }).state;
  state = { ...state, winner: state.players[1], winningLine: ['10,11'] };

  const next = createRematch(state, 2);
  assert.deepEqual(next.board, {});
  assert.equal(next.winner, null);
  assert.deepEqual(next.winningLine, []);
  assert.deepEqual(next.players.map(p => p.cubesLeft), [2, 2, 2]);
  assert.equal(next.firstPlayer, 1);
  assert.equal(next.currentPlayer, 1);
  assert.equal(next.winCondition, state.winCondition);

  // And on again, wrapping round
  assert.equal(createRematch(createRematch(next, 2), 2).currentPlayer, 0);
});

test('createRematch skips players who left', () => {
  const state = removePlayer(newGame(3), 1);
  const next = createRematch(state, 2);
  assert.equal(next.players[1].out, true);
  assert.equal(next.currentPlayer, 2);
});

test('every place and move is recorded in order', () => {
  let state = newGame(2, { cubesPerPlayer: 1 });
  state = play(state, place(0, 10, 10), place(1, 10, 11), move(0, [10, 10], [11, 11]));
  assert.deepEqual(state.moves, [
    { type: 'place', playerId: 0, row: 10, col: 10 },
    { type: 'place', playerId: 1, row: 10, col: 11 },
    { type: 'move', playerId: 0, row: 11, col: 11, fromRow: 10, fromCol: 10 }
  ]);
  // Skips and rejected actions add nothing
  state = play(state, skip(1));
  assert.equal(state.moves.length, 3);
  assert.equal(applyAction(state, place(0, 0, 0)).ok, false);
  assert.deepEqual(createRematch(state, 1).moves, []);
});
