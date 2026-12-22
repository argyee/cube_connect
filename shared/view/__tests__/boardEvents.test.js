import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffBoards, orderLine, planBoardChange } from '../boardEvents.ts';

test('diffBoards finds a single placed cube', () => {
  assert.deepEqual(diffBoards({ '1,1': 0 }, { '1,1': 0, '1,2': 1 }), [{ type: 'place', key: '1,2', playerId: 1 }]);
});

test('diffBoards finds player 1 (id 0) placing on an empty board', () => {
  assert.deepEqual(diffBoards({}, { '5,5': 0 }), [{ type: 'place', key: '5,5', playerId: 0 }]);
});

test('diffBoards finds a moved cube', () => {
  assert.deepEqual(diffBoards({ '1,1': 0, '1,2': 1 }, { '1,1': 0, '2,1': 1 }), [
    { type: 'move', from: '1,2', to: '2,1', playerId: 1 }
  ]);
});

test('diffBoards ignores big or unclear changes', () => {
  assert.deepEqual(diffBoards(null, { '1,1': 0 }), []);
  assert.deepEqual(diffBoards({ '1,1': 0, '1,2': 1 }, {}), [], 'reset');
  assert.deepEqual(diffBoards({}, { '1,1': 0, '1,2': 1 }), [], 'random board');
  assert.deepEqual(diffBoards({ '1,1': 0 }, { '1,2': 1 }), [], 'a cube changed owner');
  assert.deepEqual(diffBoards({ '1,1': 0 }, { '1,1': 1 }), [], 'same square, new owner');
  const same = { '1,1': 0 };
  assert.deepEqual(diffBoards(same, same), []);
});

test('orderLine sorts a line from one end to the other', () => {
  assert.deepEqual(orderLine(['3,3', '1,1', '2,2']), ['1,1', '2,2', '3,3']);
  assert.deepEqual(orderLine(['4,2', '1,2', '3,2', '2,2']), ['1,2', '2,2', '3,2', '4,2'], 'vertical');
  assert.deepEqual(orderLine(['1,3', '3,1', '2,2']), ['3,1', '2,2', '1,3'], 'anti-diagonal');
});

test('planBoardChange plays single steps and redraws for anything bigger', () => {
  const board = { '1,1': 0, '1,2': 1 };
  assert.deepEqual(planBoardChange(board, { ...board }), [], 'nothing changed');
  assert.deepEqual(planBoardChange(board, { ...board, '1,3': 0 }), [{ type: 'place', key: '1,3', playerId: 0 }]);
  assert.equal(planBoardChange(board, {}), null, 'reset');
  assert.equal(planBoardChange(board, { '1,1': 0 }), null, 'a cube vanished with no spell to explain it');
  assert.equal(planBoardChange({}, board), null, 'random board');
});

test('planBoardChange accounts for a burned cube', () => {
  const board = { '1,1': 0, '1,2': 1 };
  assert.deepEqual(planBoardChange(board, { '1,1': 0 }, ['1,2']), []);
  assert.deepEqual(
    planBoardChange(board, { '1,1': 0, '1,2': 0 }, ['1,2']),
    [{ type: 'place', key: '1,2', playerId: 0 }],
    'burned, then the same square filled'
  );
});
