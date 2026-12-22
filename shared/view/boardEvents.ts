/**
 * What happened on the board between two states, in grid terms. Any board
 * view (the 2D board today, a 3D board later) can use these to decide which
 * animation to play, without knowing how the other view draws it.
 */
import type { Board, CubeKey } from '../rules/types.ts';
import { parseCubeKey } from '../rules/board.ts';

export type BoardEvent =
  | { type: 'place'; key: CubeKey; playerId: number }
  | { type: 'move'; from: CubeKey; to: CubeKey; playerId: number };

/**
 * The single place or move that turns `prev` into `next`. Anything bigger
 * (a new game, a random board, a reconnect) returns an empty list, because
 * replaying it cube by cube would only be noise.
 */
export const diffBoards = (prev: Board | null | undefined, next: Board): BoardEvent[] => {
  if (!prev || prev === next) return [];
  const added: CubeKey[] = [];
  const removed: CubeKey[] = [];
  for (const key of Object.keys(next)) {
    if (prev[key] === undefined) added.push(key);
    else if (prev[key] !== next[key]) return [];
  }
  for (const key of Object.keys(prev)) {
    if (next[key] === undefined) removed.push(key);
  }

  if (added.length === 1 && removed.length === 0) {
    return [{ type: 'place', key: added[0], playerId: next[added[0]] }];
  }
  if (added.length === 1 && removed.length === 1 && prev[removed[0]] === next[added[0]]) {
    return [{ type: 'move', from: removed[0], to: added[0], playerId: next[added[0]] }];
  }
  return [];
};

/**
 * The winning line's squares in order from one end to the other, so a light
 * can sweep along it. The rules return them in no promised order.
 */
export const orderLine = (keys: CubeKey[]): CubeKey[] =>
  [...keys].sort((a, b) => {
    const pa = parseCubeKey(a);
    const pb = parseCubeKey(b);
    return pa.col - pb.col || pa.row - pb.row;
  });

/**
 * How a board view gets from what it shows to `next`, one animation at a time.
 * `burned` lists the cubes Fireball just took: that square may already hold a
 * new cube. Returns null when the change isn't a single step (a new game, a
 * random board, moves missed while offline), so the view should redraw itself.
 */
export const planBoardChange = (prev: Board, next: Board, burned: CubeKey[] = []): BoardEvent[] | null => {
  const base: Board = { ...prev };
  for (const key of burned) delete base[key];
  const keys = Object.keys(next);
  if (keys.length === Object.keys(base).length && keys.every((key) => base[key] === next[key])) return [];
  const steps = diffBoards(base, next);
  return steps.length ? steps : null;
};
