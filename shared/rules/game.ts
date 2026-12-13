/**
 * The game as pure state transitions. `applyAction(state, action)` never
 * mutates its input: it returns `{ ok: true, state }` with a new state, or
 * `{ ok: false, error: { code, message } }` and leaves the game unchanged.
 *
 * State shape (matches what the server already sends to clients):
 *   board          { "row,col": playerId }
 *   players        [{ id, name, color, cubesLeft, out? }]  index === id
 *   currentPlayer  index of the player whose turn it is
 *   winCondition   cubes in a row needed to win
 *   winner         the winning player object, or null
 *   winningLine    keys of the winning line ([] when won by elimination)
 *   gridSize       board size (defaults to GRID_SIZE)
 *
 * Actions, each with `player` (the index of the player acting):
 *   { type: 'place', player, row, col }
 *   { type: 'move',  player, from: { row, col }, to: { row, col } }
 *   { type: 'skip',  player }   pass the turn (used for timeouts too)
 */

import {
  GRID_SIZE,
  getCubeKey,
  isValidPosition,
  isOccupied,
  touchesAnyCube,
  canLiftCube,
  findWinningLine
} from './board.ts';
import type {
  ActionResult,
  GameAction,
  GameState,
  MoveAction,
  MoveRecord,
  PlaceAction,
  Player,
  RuleErrorCode
} from './types.ts';

export const ERRORS: Record<RuleErrorCode, string> = {
  BAD_ACTION: 'That action is not recognised',
  GAME_OVER: 'Game is over',
  NOT_YOUR_TURN: 'Not your turn',
  OFF_BOARD: 'That square is not on the board',
  OCCUPIED: 'Square already occupied',
  NOT_TOUCHING: 'Must touch an existing cube (horizontally or vertically)',
  NO_CUBES_LEFT: 'You have no cubes left to place; move one instead',
  STILL_PLACING: 'Place all your cubes before moving any',
  NO_CUBE: 'There is no cube there',
  NOT_YOUR_CUBE: "That's not your cube!",
  BREAKS_CONNECTIVITY: 'Cannot move this cube - would break connectivity!',
  SAME_SQUARE: 'Move the cube to a different square'
};

const fail = (code: RuleErrorCode): ActionResult => ({ ok: false, error: { code, message: ERRORS[code] } });

/** A fresh game. `players` is a list of { name, color } (ids are assigned by index). */
export interface NewGameOptions {
  players: { name: string; color: string }[];
  cubesPerPlayer: number;
  winCondition: number;
  gridSize?: number;
}

export const createGame = ({ players, cubesPerPlayer, winCondition, gridSize = GRID_SIZE }: NewGameOptions): GameState => ({
  board: {},
  players: players.map((p, i) => ({ ...p, id: i, cubesLeft: cubesPerPlayer })),
  currentPlayer: 0,
  winCondition,
  winner: null,
  winningLine: [],
  gridSize,
  firstPlayer: 0,
  moves: []
});

/**
 * A new game with the same players and settings: an empty board, everyone's
 * cubes back in hand, and the first turn passed to the next player still in.
 * Players who left stay out.
 */
export const createRematch = (previous: GameState, cubesPerPlayer: number): GameState => {
  const players = previous.players.map(p => ({ ...p, cubesLeft: cubesPerPlayer }));
  const firstPlayer = getNextActivePlayer(players, previous.firstPlayer ?? 0);
  return {
    ...previous,
    board: {},
    players,
    currentPlayer: firstPlayer,
    firstPlayer,
    winner: null,
    winningLine: [],
    moves: []
  };
};

/** True while the player still has cubes to place. */
export const isPlacementPhase = (state: GameState, player: number = state.currentPlayer): boolean =>
  state.players[player].cubesLeft > 0;

/** Index of the next player after `current` who is still in the game. */
export const getNextActivePlayer = (players: Pick<Player, 'out'>[], current: number): number => {
  const count = players.length;
  for (let step = 1; step <= count; step++) {
    const candidate = (current + step) % count;
    if (!players[candidate]?.out) return candidate;
  }
  return current;
};

const isPosition = (p: unknown): p is { row: unknown; col: unknown } => p !== null && typeof p === 'object';

/** Shared checks for any action, before the type-specific rules. */
const checkTurn = (state: GameState, action: { player: unknown }): ActionResult | null => {
  if (state.winner) return fail('GAME_OVER');
  if (action.player !== state.currentPlayer) return fail('NOT_YOUR_TURN');
  return null;
};

/** End the current player's turn: declare a win or pass to the next player. */
const finishTurn = (
  state: GameState,
  board: GameState['board'],
  players: Player[],
  record: MoveRecord
): GameState => {
  const { playerId, row, col } = record;
  const line = findWinningLine(board, row, col, playerId, state.winCondition);
  return {
    ...state,
    board,
    players,
    moves: [...(state.moves ?? []), record],
    winner: line ? players[state.currentPlayer] : null,
    winningLine: line || [],
    currentPlayer: line ? state.currentPlayer : getNextActivePlayer(players, state.currentPlayer)
  };
};

const applyPlace = (state: GameState, { row, col }: PlaceAction): ActionResult => {
  const gridSize = state.gridSize ?? GRID_SIZE;
  if (!isValidPosition(row, col, gridSize)) return fail('OFF_BOARD');
  if (!isPlacementPhase(state)) return fail('NO_CUBES_LEFT');

  const key = getCubeKey(row, col);
  if (isOccupied(state.board, key)) return fail('OCCUPIED');
  const isFirstCube = Object.keys(state.board).length === 0;
  if (!isFirstCube && !touchesAnyCube(row, col, state.board)) return fail('NOT_TOUCHING');

  const me = state.players[state.currentPlayer];
  const board = { ...state.board, [key]: me.id };
  const players = state.players.map((p, i) =>
    i === state.currentPlayer ? { ...p, cubesLeft: p.cubesLeft - 1 } : p
  );
  return { ok: true, state: finishTurn(state, board, players, { type: 'place', playerId: me.id, row, col }) };
};

const applyMove = (state: GameState, { from, to }: MoveAction): ActionResult => {
  const gridSize = state.gridSize ?? GRID_SIZE;
  if (!isPosition(from) || !isPosition(to)) return fail('BAD_ACTION');
  if (!isValidPosition(from.row, from.col, gridSize) || !isValidPosition(to.row, to.col, gridSize)) {
    return fail('OFF_BOARD');
  }
  if (isPlacementPhase(state)) return fail('STILL_PLACING');

  const fromKey = getCubeKey(from.row, from.col);
  const toKey = getCubeKey(to.row, to.col);
  const me = state.players[state.currentPlayer];

  if (!isOccupied(state.board, fromKey)) return fail('NO_CUBE');
  if (state.board[fromKey] !== me.id) return fail('NOT_YOUR_CUBE');
  if (fromKey === toKey) return fail('SAME_SQUARE');
  if (isOccupied(state.board, toKey)) return fail('OCCUPIED');
  if (!canLiftCube(state.board, fromKey)) return fail('BREAKS_CONNECTIVITY');

  const lifted = { ...state.board };
  delete lifted[fromKey];
  if (Object.keys(lifted).length > 0 && !touchesAnyCube(to.row, to.col, lifted)) {
    return fail('NOT_TOUCHING');
  }

  const board = { ...lifted, [toKey]: me.id };
  const record: MoveRecord = { type: 'move', playerId: me.id, row: to.row, col: to.col, fromRow: from.row, fromCol: from.col };
  return { ok: true, state: finishTurn(state, board, state.players, record) };
};

const applySkip = (state: GameState): ActionResult => ({
  ok: true,
  state: { ...state, currentPlayer: getNextActivePlayer(state.players, state.currentPlayer) }
});

/**
 * Apply one action. `action` is typed loosely on purpose: it may come straight
 * off the network, and every field is checked here before it is trusted.
 */
export const applyAction = (state: GameState, action: unknown): ActionResult => {
  if (!action || typeof action !== 'object') return fail('BAD_ACTION');
  const candidate = action as GameAction;
  if (candidate.type !== 'place' && candidate.type !== 'move' && candidate.type !== 'skip') {
    return fail('BAD_ACTION');
  }

  const turnError = checkTurn(state, candidate);
  if (turnError) return turnError;

  switch (candidate.type) {
    case 'place': return applyPlace(state, candidate);
    case 'move': return applyMove(state, candidate);
    case 'skip': return applySkip(state);
  }
};

/**
 * Take a player out of the game (they left for good). Their cubes stay on the
 * board. If it was their turn, play passes on; if only one player remains,
 * that player wins. Returns the new state.
 */
export const removePlayer = (state: GameState, player: number): GameState => {
  if (!state.players[player] || state.players[player].out) return state;

  const players = state.players.map((p, i) => (i === player ? { ...p, out: true } : p));
  const next = { ...state, players };
  if (state.winner) return next;

  const remaining = players.filter(p => !p.out);
  if (remaining.length === 1) {
    return { ...next, winner: remaining[0], winningLine: [] };
  }
  if (state.currentPlayer === player) {
    return { ...next, currentPlayer: getNextActivePlayer(players, player) };
  }
  return next;
};
