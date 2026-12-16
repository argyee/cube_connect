import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame,
  createRematch,
  applyAction,
  removePlayer,
  createArcane,
  publicArcane,
  buildDeck,
  MAX_MANA,
  HAND_SIZE
} from '../index.ts';

const newGame = (count = 2, { cubesPerPlayer = 6, winCondition = 4, seed = 42 } = {}) =>
  createGame({
    players: Array.from({ length: count }, (_, i) => ({ name: `P${i + 1}`, color: `c${i}` })),
    cubesPerPlayer,
    winCondition,
    arcane: true,
    seed
  });

const play = (state, ...actions) =>
  actions.reduce((s, action) => {
    const result = applyAction(s, action);
    assert.ok(result.ok, `${JSON.stringify(action)} rejected: ${result.error?.code}`);
    return result.state;
  }, state);

const rejects = (state, action, code) => {
  const result = applyAction(state, action);
  assert.equal(result.ok, false, `expected ${code}`);
  assert.equal(result.error.code, code);
};

const place = (player, row, col) => ({ type: 'place', player, row, col });
const move = (player, from, to) => ({ type: 'move', player, from: { row: from[0], col: from[1] }, to: { row: to[0], col: to[1] } });
const skip = (player) => ({ type: 'skip', player });
const cast = (player, card, target) =>
  target ? { type: 'cast', player, card, target: { row: target[0], col: target[1] } } : { type: 'cast', player, card };

/** Give a player a known hand and mana, so a test doesn't depend on the shuffle. */
const withHand = (state, player, hand, mana = MAX_MANA) => ({
  ...state,
  arcane: {
    ...state.arcane,
    hands: state.arcane.hands.map((h, i) => (i === player ? hand : h)),
    mana: state.arcane.mana.map((m, i) => (i === player ? mana : m))
  }
});

test('an Arcane game deals 3 cards each from one deck and gives the first player 1 mana', () => {
  const s = newGame(3);
  assert.equal(s.arcane.hands.length, 3);
  for (const hand of s.arcane.hands) assert.equal(hand.length, HAND_SIZE);
  assert.equal(s.arcane.deckCount, buildDeck().length - 3 * HAND_SIZE);
  assert.deepEqual(s.arcane.mana, [1, 0, 0]);
});

test('Classic games have no Arcane state and reject casts', () => {
  const s = createGame({ players: [{ name: 'a', color: 'x' }, { name: 'b', color: 'y' }], cubesPerPlayer: 4, winCondition: 4 });
  assert.equal(s.arcane, null);
  rejects(s, cast(0, 0), 'NO_SPELLS');
});

test('the same seed deals the same hands; publicArcane hides the deck and seed', () => {
  assert.deepEqual(newGame(2, { seed: 7 }).arcane.hands, newGame(2, { seed: 7 }).arcane.hands);
  const pub = publicArcane(createArcane(2, 7));
  assert.equal(pub.deck, undefined);
  assert.equal(pub.rng, undefined);
  assert.equal(typeof pub.deckCount, 'number');
});

test('mana: +1 at the start of each turn, capped at 5', () => {
  let s = newGame(2);
  s = play(s, place(0, 5, 5));
  assert.deepEqual(s.arcane.mana, [1, 1]);
  s = play(s, place(1, 5, 6));
  assert.deepEqual(s.arcane.mana, [2, 1]);
  for (let i = 0; i < 10; i++) s = play(s, skip(s.currentPlayer));
  assert.equal(s.arcane.mana[0], MAX_MANA);
});

test('casting costs mana, does not end the turn, and draws a new card', () => {
  let s = play(newGame(2), place(0, 5, 5), place(1, 5, 6));
  s = withHand(s, 0, ['ward', 'frost', 'haste'], 3);
  const deckBefore = s.arcane.deckCount;
  s = play(s, cast(0, 0, [5, 5]));
  assert.equal(s.currentPlayer, 0);
  assert.equal(s.arcane.mana[0], 2);
  assert.equal(s.arcane.hands[0].length, 3);
  assert.deepEqual(s.arcane.hands[0].slice(0, 2), ['frost', 'haste']);
  assert.equal(s.arcane.deckCount, deckBefore - 1);
  assert.deepEqual(s.arcane.events, [{ type: 'cast', spell: 'ward', player: 0, target: '5,5', owner: 0 }]);
  assert.equal(s.moves.at(-1).type, 'cast');
  // One spell per turn
  rejects(s, cast(0, 0, [5, 6]), 'ALREADY_CAST');
  s = play(s, place(0, 4, 5));
  assert.equal(s.currentPlayer, 1);
});

test('casting needs enough mana, a valid card and a valid target', () => {
  let s = play(newGame(2), place(0, 5, 5), place(1, 5, 6));
  s = withHand(s, 0, ['fireball', 'frost', 'ward'], 1);
  rejects(s, cast(0, 0, [5, 6]), 'NO_MANA');
  rejects(s, cast(0, 7), 'NO_CARD');
  rejects(s, cast(0, 1), 'NEEDS_TARGET');
  rejects(s, cast(0, 1, [5, 5]), 'NOT_ENEMY');
  rejects(s, cast(0, 1, [9, 9]), 'NO_CUBE');
  rejects(s, cast(0, 2, [5, 6]), 'NOT_YOUR_CUBE');
  rejects(s, cast(1, 1, [5, 5]), 'NOT_YOUR_TURN');
});

test('Fireball burns an enemy cube, gives its owner 1 mana, and never splits the group', () => {
  // Row of three: 0 at (5,5), 1 at (5,6), 0 at (5,7). The middle cube holds the group together.
  let s = play(newGame(2), place(0, 5, 5), place(1, 5, 6), place(0, 5, 7), place(1, 4, 7));
  s = withHand(s, 0, ['fireball', 'fireball', 'ward'], 3);
  rejects(s, cast(0, 0, [5, 6]), 'BREAKS_CONNECTIVITY');
  const ownerMana = s.arcane.mana[1];
  s = play(s, cast(0, 0, [4, 7]));
  assert.equal(s.board['4,7'], undefined);
  assert.equal(s.arcane.mana[1], ownerMana + 1);
  assert.equal(s.players[1].cubesLeft, 4, 'burned cubes are not returned');
  // Cooldown: can't Fireball again on the next 2 turns
  s = play(s, place(0, 6, 5), skip(1));
  s = withHand(s, 0, ['fireball', 'ward', 'ward'], 5);
  rejects(s, cast(0, 0, [5, 6]), 'COOLDOWN');
  s = play(s, skip(0), skip(1));
  rejects(withHand(s, 0, ['fireball'], 5), cast(0, 0, [5, 6]), 'COOLDOWN');
  s = play(s, skip(0), skip(1));
  // Allowed again (fails on connectivity, not cooldown)
  rejects(withHand(s, 0, ['fireball'], 5), cast(0, 0, [5, 6]), 'BREAKS_CONNECTIVITY');
});

test("Frost Lock: the cube can't move for its owner's next 2 turns, then thaws", () => {
  let s = newGame(2, { cubesPerPlayer: 1 });
  s = play(s, place(0, 5, 5), place(1, 5, 6));
  s = withHand(s, 0, ['frost'], 1);
  s = play(s, cast(0, 0, [5, 6]), move(0, [5, 5], [6, 6]));
  assert.equal(s.arcane.statuses['5,6'].frozen, 2);
  rejects(s, move(1, [5, 6], [7, 6]), 'FROZEN');
  s = play(s, skip(1), skip(0));
  rejects(s, move(1, [5, 6], [7, 6]), 'FROZEN');
  s = play(s, skip(1));
  assert.equal(s.arcane.statuses['5,6'], undefined);
  assert.deepEqual(s.arcane.events, [{ type: 'thaw', key: '5,6' }]);
  s = play(s, skip(0), move(1, [5, 6], [7, 6]));
});

test('a frozen cube does not count toward its owner winning line', () => {
  // Player 1 has 3 in a column and the 4th placement would win, but one is frozen
  let s = newGame(2, { cubesPerPlayer: 5, winCondition: 4 });
  s = play(s, place(0, 5, 5), place(1, 5, 6), place(0, 4, 5), place(1, 6, 6), place(0, 3, 5), place(1, 7, 6));
  s = withHand(s, 0, ['frost'], 1);
  s = play(s, cast(0, 0, [6, 6]), place(0, 4, 6));
  assert.equal(s.winner, null);
  s = play(s, place(1, 8, 6));
  assert.equal(s.winner, null, 'the frozen cube breaks the line');
});

test('a cube that thaws into a line wins for its owner', () => {
  let s = newGame(2, { cubesPerPlayer: 5, winCondition: 4 });
  s = play(s, place(0, 5, 5), place(1, 5, 6), place(0, 4, 5), place(1, 6, 6), place(0, 3, 5), place(1, 7, 6));
  s = withHand(s, 0, ['frost'], 1);
  s = play(s, cast(0, 0, [6, 6]), place(0, 4, 6), place(1, 8, 6));
  assert.equal(s.winner, null);
  s = play(s, skip(0), skip(1));
  assert.equal(s.winner?.id, 1);
  assert.equal(s.winningLine.length, 4);
});

test('Ward makes a cube immune to spells and travels with it', () => {
  let s = newGame(2, { cubesPerPlayer: 1 });
  s = play(s, place(0, 5, 5), place(1, 5, 6));
  s = withHand(s, 0, ['ward'], 1);
  s = play(s, cast(0, 0, [5, 5]), move(0, [5, 5], [6, 6]));
  assert.equal(s.arcane.statuses['6,6'].warded, 3);
  s = withHand(s, 1, ['frost', 'fireball'], 5);
  rejects(s, cast(1, 0, [6, 6]), 'WARDED');
  rejects(s, cast(1, 1, [6, 6]), 'WARDED');
  // Lasts 3 more of its owner's turns
  s = play(s, skip(1), skip(0), skip(1), skip(0), skip(1));
  assert.ok(s.arcane.statuses['6,6']);
  s = play(s, skip(0));
  assert.equal(s.arcane.statuses['6,6'], undefined);
  assert.deepEqual(s.arcane.events, [{ type: 'wardEnd', key: '6,6' }]);
});

test('Haste gives a second place or move in the same turn', () => {
  let s = play(newGame(2), place(0, 5, 5), place(1, 5, 6));
  s = withHand(s, 0, ['haste'], 2);
  s = play(s, cast(0, 0), place(0, 4, 5));
  assert.equal(s.currentPlayer, 0);
  s = play(s, place(0, 3, 5));
  assert.equal(s.currentPlayer, 1);
  assert.equal(s.players[0].cubesLeft, 3);
});

test('Haste can win on the second action', () => {
  let s = newGame(2, { cubesPerPlayer: 5, winCondition: 4 });
  s = play(s, place(0, 5, 5), place(1, 5, 6), place(0, 4, 5), place(1, 6, 6));
  s = withHand(s, 0, ['haste'], 2);
  s = play(s, cast(0, 0), place(0, 3, 5), place(0, 2, 5));
  assert.equal(s.winner?.id, 0);
});

test('applyAction never mutates an Arcane state', () => {
  let s = play(newGame(2), place(0, 5, 5), place(1, 5, 6));
  s = withHand(s, 0, ['fireball', 'frost', 'haste'], 5);
  const snapshot = JSON.stringify(s);
  applyAction(s, cast(0, 1, [5, 6]));
  applyAction(s, cast(0, 2));
  applyAction(s, place(0, 4, 5));
  assert.equal(JSON.stringify(s), snapshot);
});

test('a rematch deals new hands and resets mana', () => {
  let s = play(newGame(2), place(0, 5, 5), place(1, 5, 6));
  s = { ...s, winner: s.players[0] };
  const r = createRematch(s, 6);
  assert.equal(r.currentPlayer, 1);
  assert.deepEqual(r.arcane.mana, [0, 1]);
  assert.equal(r.arcane.hands[0].length, HAND_SIZE);
  assert.deepEqual(r.arcane.statuses, {});
});

test('when the current player leaves, the next player gets their mana', () => {
  const s = removePlayer(newGame(3), 0);
  assert.equal(s.currentPlayer, 1);
  assert.equal(s.arcane.mana[1], 1);
});

test('getSpellTargets highlights only legal cubes', async () => {
  const { getSpellTargets } = await import('../index.ts');
  let s = play(newGame(2), place(0, 5, 5), place(1, 5, 6), place(0, 5, 7), place(1, 4, 7));
  assert.deepEqual([...getSpellTargets(s.board, s.arcane, 0, 'fireball')], ['4,7']);
  assert.deepEqual([...getSpellTargets(s.board, s.arcane, 0, 'frost')].sort(), ['4,7', '5,6']);
  assert.deepEqual([...getSpellTargets(s.board, s.arcane, 0, 'ward')].sort(), ['5,5', '5,7']);
  assert.equal(getSpellTargets(s.board, s.arcane, 0, 'haste').size, 0);
  s = { ...s, arcane: { ...s.arcane, statuses: { '4,7': { warded: 2 } } } };
  assert.equal(getSpellTargets(s.board, s.arcane, 0, 'fireball').size, 0);
});

test('spells work when player ids are not their indexes (local games number players from 1)', () => {
  let s = newGame(2, { cubesPerPlayer: 1 });
  s = { ...s, players: s.players.map(p => ({ ...p, id: p.id + 1 })) };
  s = play(s, place(0, 5, 5), place(1, 5, 6));
  assert.deepEqual(s.board, { '5,5': 1, '5,6': 2 });
  s = withHand(s, 0, ['frost', 'ward', 'fireball'], 5);
  rejects(s, cast(0, 0, [5, 5]), 'NOT_ENEMY');
  s = play(s, cast(0, 0, [5, 6]));
  assert.equal(s.moves.at(-1).playerId, 1);
  s = play(s, move(0, [5, 5], [6, 6]));
  rejects(s, move(1, [5, 6], [7, 6]), 'FROZEN');
  // The frozen cube belongs to id 2: it ticks on player 2's turns and thaws
  s = play(s, skip(1), skip(0), skip(1));
  assert.equal(s.arcane.statuses['5,6'], undefined);
});
