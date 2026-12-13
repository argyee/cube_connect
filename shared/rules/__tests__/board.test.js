import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRID_SIZE,
  getMoveTargets,
  getCubeKey,
  parseCubeKey,
  isValidPosition,
  isValidCubeKey,
  isOccupied,
  touchesAnyCube,
  getConnectedComponents,
  canLiftCube,
  getDisconnectedCubes,
  findWinningLine
} from '../index.ts';

// Build a board from rows of text: '.' empty, digits are player ids.
const boardFrom = (...rows) => {
  const board = {};
  rows.forEach((line, row) => {
    [...line].forEach((ch, col) => {
      if (ch !== '.') board[getCubeKey(row, col)] = Number(ch);
    });
  });
  return board;
};

test('keys round-trip', () => {
  assert.equal(getCubeKey(3, 17), '3,17');
  assert.deepEqual(parseCubeKey('3,17'), { row: 3, col: 17 });
});

test('isValidPosition accepts only integer squares on the board', () => {
  assert.equal(GRID_SIZE, 20);
  assert.equal(isValidPosition(0, 0), true);
  assert.equal(isValidPosition(19, 19), true);
  for (const [r, c] of [[20, 0], [0, 20], [-1, 0], [1.5, 2], ['3', 4], [null, 1], [NaN, 0]]) {
    assert.equal(isValidPosition(r, c), false, `${r},${c}`);
  }
  assert.equal(isValidPosition(9, 9, 10), true);
  assert.equal(isValidPosition(10, 9, 10), false);
});

test('isValidCubeKey rejects malformed and off-board keys', () => {
  assert.equal(isValidCubeKey('0,19'), true);
  for (const key of ['20,1', '-1,1', '1,', 'a,b', ' 1,2', 12, null, {}]) {
    assert.equal(isValidCubeKey(key), false, String(key));
  }
});

test("player 1's cubes (id 0) count as occupied", () => {
  const board = boardFrom('0');
  assert.equal(isOccupied(board, '0,0'), true);
  assert.equal(isOccupied(board, '0,1'), false);
  assert.equal(touchesAnyCube(0, 1, board), true);
});

test('touchesAnyCube ignores diagonals', () => {
  const board = boardFrom('1.', '..');
  assert.equal(touchesAnyCube(1, 1, board), false);
  assert.equal(touchesAnyCube(1, 0, board), true);
});

test('getConnectedComponents groups orthogonal neighbours only', () => {
  const board = boardFrom('00.', '..1', '..1');
  const sizes = getConnectedComponents(board).map(c => c.size).sort();
  assert.deepEqual(sizes, [2, 2]);
  assert.equal(getConnectedComponents({}).length, 0);
});

test('canLiftCube: a bridge cube cannot be lifted, an end cube can', () => {
  // 0 1 0 in a row: the middle one holds the group together
  const board = boardFrom('010');
  assert.equal(canLiftCube(board, '0,1'), false);
  assert.equal(canLiftCube(board, '0,0'), true);
  assert.equal(canLiftCube(board, '0,2'), true);
});

test('canLiftCube: a cube in a loop can be lifted', () => {
  const board = boardFrom('01', '10');
  for (const key of Object.keys(board)) assert.equal(canLiftCube(board, key), true, key);
});

test('canLiftCube: lifting from one or two cubes is always fine', () => {
  assert.equal(canLiftCube(boardFrom('0'), '0,0'), true);
  assert.equal(canLiftCube(boardFrom('01'), '0,0'), true);
});

test('getDisconnectedCubes returns the cubes outside the largest group', () => {
  // T shape: lifting the centre leaves groups of 2, 1 and 1
  const board = boardFrom('.0.', '000', '.1.', '.1.');
  const cut = getDisconnectedCubes(board, '1,1').sort();
  assert.deepEqual(cut, ['0,1', '1,0', '1,2'].sort());
  assert.deepEqual(getDisconnectedCubes(board, '3,1'), []);
});

test('findWinningLine detects all four directions', () => {
  // [board, row, col] where row/col is the last cube of the line
  const cases = {
    horizontal: [boardFrom('1111'), 0, 3],
    vertical: [boardFrom('1', '1', '1', '1'), 3, 0],
    diagonal: [boardFrom('1...', '.1..', '..1.', '...1'), 3, 3],
    antiDiagonal: [boardFrom('...1', '..1.', '.1..', '1...'), 3, 0]
  };
  for (const [name, [board, row, col]] of Object.entries(cases)) {
    const line = findWinningLine(board, row, col, 1, 4);
    assert.equal(line?.length, 4, name);
  }
});

test('findWinningLine works from the middle of a line and returns the full line', () => {
  const board = boardFrom('00000');
  assert.deepEqual(findWinningLine(board, 0, 2, 0, 4), ['0,0', '0,1', '0,2', '0,3', '0,4']);
});

test('findWinningLine needs the same player all the way', () => {
  assert.equal(findWinningLine(boardFrom('1101'), 0, 0, 1, 4), null);
  assert.equal(findWinningLine(boardFrom('111'), 0, 0, 1, 4), null);
  assert.ok(findWinningLine(boardFrom('0000'), 0, 0, 0, 4), 'player 1 (id 0) can win');
});

test('getMoveTargets lists the empty squares a cube can move to', () => {
  // A row of three: 0,0 - 0,1 - 0,2
  const board = { '0,0': 0, '0,1': 1, '0,2': 0 };
  // The middle cube holds the row together: nowhere to go
  assert.equal(getMoveTargets(board, '0,1').size, 0);
  // The end cube can go next to what's left (0,0 and 0,1), but not back where it was
  assert.deepEqual([...getMoveTargets(board, '0,2')].sort(), ['1,0', '1,1']);
  // An empty square has no targets
  assert.equal(getMoveTargets(board, '5,5').size, 0);
});
