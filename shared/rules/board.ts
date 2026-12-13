/**
 * Board geometry and connectivity. A board is a plain object mapping
 * "row,col" keys to player ids. Player 1's id is 0, so always compare
 * squares with `=== undefined`, never by truthiness.
 */

import type { Board, CubeKey, Position } from './types.ts';

export const GRID_SIZE = 20;

export const getCubeKey = (row: number, col: number): CubeKey => `${row},${col}`;

export const parseCubeKey = (key: CubeKey): Position => {
  const [row, col] = key.split(',').map(Number);
  return { row, col };
};

/** True when row/col are integers on a board of the given size. */
export const isValidPosition = (row: unknown, col: unknown, gridSize: number = GRID_SIZE): boolean =>
  typeof row === 'number' &&
  typeof col === 'number' &&
  Number.isInteger(row) &&
  Number.isInteger(col) &&
  row >= 0 && row < gridSize &&
  col >= 0 && col < gridSize;

/** True when key is a "row,col" string for a square on the board. */
export const isValidCubeKey = (key: unknown, gridSize: number = GRID_SIZE): key is CubeKey => {
  if (typeof key !== 'string' || !/^\d+,\d+$/.test(key)) return false;
  const { row, col } = parseCubeKey(key);
  return isValidPosition(row, col, gridSize);
};

export const isOccupied = (board: Board, key: CubeKey): boolean => board[key] !== undefined;

/** The four orthogonal neighbours (connectivity never uses diagonals). */
export const getAdjacentPositions = (row: number, col: number): Position[] => [
  { row: row - 1, col },
  { row: row + 1, col },
  { row, col: col - 1 },
  { row, col: col + 1 }
];

export const touchesAnyCube = (row: number, col: number, board: Board): boolean =>
  getAdjacentPositions(row, col).some(pos => isOccupied(board, getCubeKey(pos.row, pos.col)));

/** Groups of orthogonally connected cubes, each a Set of keys. */
export const getConnectedComponents = (board: Board): Set<CubeKey>[] => {
  const visited = new Set<CubeKey>();
  const components: Set<CubeKey>[] = [];

  for (const start of Object.keys(board)) {
    if (visited.has(start)) continue;
    const component = new Set([start]);
    const queue = [start];
    visited.add(start);

    while (queue.length > 0) {
      const { row, col } = parseCubeKey(queue.shift() as CubeKey);
      for (const pos of getAdjacentPositions(row, col)) {
        const key = getCubeKey(pos.row, pos.col);
        if (isOccupied(board, key) && !visited.has(key)) {
          visited.add(key);
          component.add(key);
          queue.push(key);
        }
      }
    }
    components.push(component);
  }

  return components;
};

const withoutCube = (board: Board, key: CubeKey): Board => {
  const next = { ...board };
  delete next[key];
  return next;
};

/**
 * Whether the cube at `key` can be lifted: every other cube on the board
 * must stay in one connected group without it.
 */
export const canLiftCube = (board: Board, key: CubeKey): boolean => getConnectedComponents(withoutCube(board, key)).length <= 1;

/**
 * Every empty square the cube at `key` could be moved to: none if lifting it
 * would split the group, otherwise each empty square touching another cube.
 * Used to highlight drop targets; applyAction remains the final check.
 */
export const getMoveTargets = (board: Board, key: CubeKey, gridSize: number = GRID_SIZE): Set<CubeKey> => {
  const targets = new Set<CubeKey>();
  if (!isOccupied(board, key) || !canLiftCube(board, key)) return targets;
  const lifted = withoutCube(board, key);
  for (const cube of Object.keys(lifted)) {
    const { row, col } = parseCubeKey(cube);
    for (const p of getAdjacentPositions(row, col)) {
      const target = getCubeKey(p.row, p.col);
      if (target !== key && !isOccupied(lifted, target) && isValidPosition(p.row, p.col, gridSize)) targets.add(target);
    }
  }
  return targets;
};

/**
 * The cubes that would be cut off if the cube at `key` were lifted: every
 * cube outside the largest remaining group. Empty when lifting is allowed.
 */
export const getDisconnectedCubes = (board: Board, key: CubeKey): CubeKey[] => {
  const components = getConnectedComponents(withoutCube(board, key));
  if (components.length <= 1) return [];
  const largest = components.reduce((a, b) => (b.size > a.size ? b : a));
  return components.filter(c => c !== largest).flatMap(c => [...c]);
};

const DIRECTIONS = [
  { dr: 0, dc: 1 },  // horizontal
  { dr: 1, dc: 0 },  // vertical
  { dr: 1, dc: 1 },  // diagonal
  { dr: 1, dc: -1 }  // anti-diagonal
];

/**
 * Whether the cube at row/col completes a line of `winCondition` or more of
 * the player's cubes in any direction. Returns the whole line when it does.
 */
export const findWinningLine = (
  board: Board,
  row: number,
  col: number,
  playerId: number,
  winCondition: number
): CubeKey[] | null => {
  for (const { dr, dc } of DIRECTIONS) {
    const line = [getCubeKey(row, col)];
    for (let i = 1; board[getCubeKey(row + dr * i, col + dc * i)] === playerId; i++) {
      line.push(getCubeKey(row + dr * i, col + dc * i));
    }
    for (let i = 1; board[getCubeKey(row - dr * i, col - dc * i)] === playerId; i++) {
      line.unshift(getCubeKey(row - dr * i, col - dc * i));
    }
    if (line.length >= winCondition) return line;
  }
  return null;
};
