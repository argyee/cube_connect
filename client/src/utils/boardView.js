import { parseCubeKey } from '@shared/rules';

// Which part of the board to show on small screens.
//
// Every legal place or move lands next to a cube already on the board, so the
// rows and columns holding cubes plus a 2-square margin always contain every
// square a player can use. The window only grows during a game, so squares
// don't shift under a finger after each move; it starts again on an empty board.

export const FOCUS_MARGIN = 2;
export const MIN_FOCUS_SPAN = 8;
// Once the window is this wide or tall, cropping no longer helps: show it all.
export const WHOLE_BOARD_SPAN = 16;
// Boards this small (Quick, Blitz) fit a phone whole: never crop them.
export const SMALL_BOARD = 12;

const fullWindow = (gridSize) => ({ top: 0, left: 0, bottom: gridSize - 1, right: gridSize - 1 });

// Widen [lo, hi] to at least `span` squares, keeping it on the board
const widen = (lo, hi, span, gridSize) => {
  const missing = span - (hi - lo + 1);
  if (missing <= 0) return [lo, hi];
  let newLo = lo - Math.floor(missing / 2);
  let newHi = hi + Math.ceil(missing / 2);
  if (newLo < 0) { newHi -= newLo; newLo = 0; }
  if (newHi > gridSize - 1) { newLo -= newHi - (gridSize - 1); newHi = gridSize - 1; }
  return [Math.max(0, newLo), Math.min(gridSize - 1, newHi)];
};

/**
 * The rows and columns to show: the cubes' bounding box plus a margin, at least
 * MIN_FOCUS_SPAN squares each way, merged with `previous` so it never shrinks.
 * Returns the whole board once it gets close to that size anyway.
 */
export const getFocusWindow = (board, gridSize, previous = null) => {
  if (gridSize <= SMALL_BOARD) return fullWindow(gridSize);

  const keys = Object.keys(board);
  let top, left, bottom, right;

  if (keys.length === 0) {
    // Empty board: a window in the middle, where the first cube usually goes
    const start = Math.floor((gridSize - MIN_FOCUS_SPAN) / 2);
    top = left = start;
    bottom = right = start + MIN_FOCUS_SPAN - 1;
  } else {
    top = left = Infinity;
    bottom = right = -Infinity;
    for (const key of keys) {
      const { row, col } = parseCubeKey(key);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
      left = Math.min(left, col);
      right = Math.max(right, col);
    }
    top = Math.max(0, top - FOCUS_MARGIN);
    left = Math.max(0, left - FOCUS_MARGIN);
    bottom = Math.min(gridSize - 1, bottom + FOCUS_MARGIN);
    right = Math.min(gridSize - 1, right + FOCUS_MARGIN);

    if (previous) {
      top = Math.min(top, previous.top);
      left = Math.min(left, previous.left);
      bottom = Math.max(bottom, previous.bottom);
      right = Math.max(right, previous.right);
    }
  }

  [top, bottom] = widen(top, bottom, MIN_FOCUS_SPAN, gridSize);
  [left, right] = widen(left, right, MIN_FOCUS_SPAN, gridSize);

  if (bottom - top + 1 >= WHOLE_BOARD_SPAN || right - left + 1 >= WHOLE_BOARD_SPAN) {
    return fullWindow(gridSize);
  }
  return { top, left, bottom, right };
};

export const isWholeBoard = (win, gridSize) =>
  win.top === 0 && win.left === 0 && win.bottom === gridSize - 1 && win.right === gridSize - 1;

export { fullWindow };
