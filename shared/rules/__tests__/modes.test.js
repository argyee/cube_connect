import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_MODES,
  GRID_SIZE,
  resolveModeSettings,
  timerOnByDefault,
  isGameModeId,
  getGameMode,
  createGame,
  applyAction
} from '../index.ts';

const own = { cubesPerPlayer: 14, winCondition: 5 };

test('Classic keeps the room\'s own cubes and win line on the full board', () => {
  assert.deepEqual(resolveModeSettings('classic', own), {
    mode: 'classic',
    gridSize: GRID_SIZE,
    cubesPerPlayer: 14,
    winCondition: 5,
    turnSeconds: 60,
    timerLocked: false
  });
});

test('Quick and Blitz use their own presets', () => {
  assert.deepEqual(resolveModeSettings('quick', own), {
    mode: 'quick', gridSize: 12, cubesPerPlayer: 6, winCondition: 4, turnSeconds: 30, timerLocked: false
  });
  assert.deepEqual(resolveModeSettings('blitz', own), {
    mode: 'blitz', gridSize: 10, cubesPerPlayer: 5, winCondition: 4, turnSeconds: 10, timerLocked: true
  });
});

test('unknown modes fall back to Classic', () => {
  assert.equal(isGameModeId('chaos'), false);
  assert.equal(getGameMode('chaos').id, 'classic');
  assert.equal(resolveModeSettings(undefined, own).mode, 'classic');
});

test('only Classic starts with the timer off', () => {
  assert.equal(timerOnByDefault('classic'), false);
  assert.equal(timerOnByDefault('quick'), true);
  assert.equal(timerOnByDefault('blitz'), true);
});

test('every preset fits six players on its board', () => {
  for (const mode of Object.values(GAME_MODES)) {
    const cubes = mode.cubesPerPlayer ?? 20;
    assert.ok(6 * cubes < (mode.gridSize * mode.gridSize) / 2, `${mode.id} is too crowded`);
    assert.ok(mode.winCondition === null || mode.winCondition <= cubes, `${mode.id} can't be won`);
  }
});

test('a Blitz board ends at row and column 9', () => {
  const { gridSize, cubesPerPlayer, winCondition } = resolveModeSettings('blitz', own);
  const state = createGame({
    players: [{ name: 'A', color: 'a' }, { name: 'B', color: 'b' }],
    cubesPerPlayer,
    winCondition,
    gridSize
  });
  assert.equal(state.players[0].cubesLeft, 5);
  assert.equal(applyAction(state, { type: 'place', player: 0, row: 9, col: 9 }).ok, true);
  const offBoard = applyAction(state, { type: 'place', player: 0, row: 10, col: 3 });
  assert.equal(offBoard.ok, false);
  assert.equal(offBoard.error.code, 'OFF_BOARD');
});
