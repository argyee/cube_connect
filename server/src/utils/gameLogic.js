/**
 * Server-side game logic utilities
 */

export const GRID_SIZE = 20;

/**
 * True when row/col are integers inside the board.
 */
export const isValidPosition = (row, col) =>
  Number.isInteger(row) &&
  Number.isInteger(col) &&
  row >= 0 && row < GRID_SIZE &&
  col >= 0 && col < GRID_SIZE;

/**
 * True when key is a "row,col" string for a square inside the board.
 */
export const isValidCubeKey = (key) => {
  if (typeof key !== 'string' || !/^\d+,\d+$/.test(key)) return false;
  const [row, col] = key.split(',').map(Number);
  return isValidPosition(row, col);
};

export const getCubeKey = (row, col) => `${row},${col}`;

export const parseCubeKey = (key) => {
  const [row, col] = key.split(',').map(Number);
  return { row, col };
};

export const getAdjacentPositions = (row, col) => {
  return [
    { row: row - 1, col },
    { row: row + 1, col },
    { row, col: col - 1 },
    { row, col: col + 1 }
  ];
};

export const touchesAnyCube = (row, col, board) => {
  const adjacent = getAdjacentPositions(row, col);
  return adjacent.some(pos => board[getCubeKey(pos.row, pos.col)] !== undefined);
};

export const canMoveCube = (cubeKey, playerId, board) => {
  // Simulate removing the cube
  const tempBoard = { ...board };
  delete tempBoard[cubeKey];
  
  // Get ALL remaining cubes on the board (not just current player's)
  const allRemainingCubes = Object.keys(tempBoard);

  // If 0 or 1 cubes remain, no connectivity issue
  if (allRemainingCubes.length <= 1) return true;

  // Check if ALL remaining cubes stay in one connected network
  const remainingSet = new Set(allRemainingCubes);
  const visited = new Set();
  const queue = [allRemainingCubes[0]];
  visited.add(allRemainingCubes[0]);

  while (queue.length > 0) {
    const current = queue.shift();
    const { row, col } = parseCubeKey(current);
    const adjacent = getAdjacentPositions(row, col);

    for (const pos of adjacent) {
      const adjKey = getCubeKey(pos.row, pos.col);
      if (remainingSet.has(adjKey) && !visited.has(adjKey)) {
        visited.add(adjKey);
        queue.push(adjKey);
      }
    }
  }

  // All cubes must be reachable from the starting cube
  return visited.size === remainingSet.size;
};

export const checkWin = (row, col, playerId, board, winCondition) => {
  const directions = [
    { dr: 0, dc: 1 },
    { dr: 1, dc: 0 },
    { dr: 1, dc: 1 },
    { dr: 1, dc: -1 }
  ];

  for (const { dr, dc } of directions) {
    const line = [getCubeKey(row, col)];

    for (let i = 1; i < winCondition; i++) {
      const key = getCubeKey(row + dr * i, col + dc * i);
      if (board[key] === playerId) {
        line.push(key);
      } else {
        break;
      }
    }

    for (let i = 1; i < winCondition; i++) {
      const key = getCubeKey(row - dr * i, col - dc * i);
      if (board[key] === playerId) {
        line.unshift(key);
      } else {
        break;
      }
    }

    if (line.length >= winCondition) {
      return { isWin: true, winningLine: line };
    }
  }

  return { isWin: false, winningLine: [] };
};

/**
 * Index of the next player after `current` who is still in the game
 * (players removed after disconnecting are marked `out`). Returns `current`
 * when nobody else is left.
 */
export const getNextActivePlayer = (players, current) => {
  const count = players.length;
  for (let step = 1; step <= count; step++) {
    const candidate = (current + step) % count;
    if (!players[candidate]?.out) return candidate;
  }
  return current;
};
