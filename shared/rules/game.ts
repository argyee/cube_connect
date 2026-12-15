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
 *   { type: 'cast',  player, card, target? }   Arcane only: cast a spell card
 *                                              (does not end the turn)
 */

import {
  GRID_SIZE,
  getCubeKey,
  parseCubeKey,
  isValidPosition,
  isOccupied,
  touchesAnyCube,
  canLiftCube,
  findWinningLine
} from './board.ts';
import {
  SPELLS,
  FROST_TURNS,
  WARD_TURNS,
  createArcane,
  startTurn,
  endTurn,
  scoringBoard,
  spendCard,
  gainMana,
  withEvents,
  castBlocker,
  isFrozen,
  isWarded,
  type ArcaneEvent,
  type ArcaneState
} from './spells.ts';
import type {
  ActionResult,
  GameAction,
  GameState,
  CastAction,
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
  SAME_SQUARE: 'Move the cube to a different square',
  FROZEN: 'That cube is frozen and cannot move',
  NO_SPELLS: 'Spells are only in Arcane games',
  NO_CARD: 'You do not have that card',
  ALREADY_CAST: 'You already cast a spell this turn',
  NO_MANA: 'Not enough mana for that spell',
  COOLDOWN: 'That spell is still recharging',
  NEEDS_TARGET: 'Pick a cube for that spell',
  NOT_ENEMY: 'Pick an enemy cube',
  WARDED: 'That cube is warded against spells'
};

const fail = (code: RuleErrorCode): ActionResult => ({ ok: false, error: { code, message: ERRORS[code] } });

/** A fresh game. `players` is a list of { name, color } (ids are assigned by index). */
export interface NewGameOptions {
  players: { name: string; color: string }[];
  cubesPerPlayer: number;
  winCondition: number;
  gridSize?: number;
  /** Arcane: play with spell cards. `seed` shuffles the deck. */
  arcane?: boolean;
  seed?: number;
}

export const createGame = ({
  players,
  cubesPerPlayer,
  winCondition,
  gridSize = GRID_SIZE,
  arcane = false,
  seed = 1
}: NewGameOptions): GameState => ({
  board: {},
  players: players.map((p, i) => ({ ...p, id: i, cubesLeft: cubesPerPlayer })),
  currentPlayer: 0,
  winCondition,
  winner: null,
  winningLine: [],
  gridSize,
  firstPlayer: 0,
  moves: [],
  arcane: arcane ? startTurn(createArcane(players.length, seed), 0) : null
});

/**
 * A new game with the same players and settings: an empty board, everyone's
 * cubes back in hand, and the first turn passed to the next player still in.
 * Players who left stay out.
 */
export const createRematch = (previous: GameState, cubesPerPlayer: number): GameState => {
  const players = previous.players.map(p => ({ ...p, cubesLeft: cubesPerPlayer }));
  const firstPlayer = getNextActivePlayer(players, previous.firstPlayer ?? 0);
  // A new deck and hands, shuffled with the old game's random state so it differs
  const arcane = previous.arcane
    ? startTurn(createArcane(players.length, (previous.arcane.rng ?? 1) + previous.arcane.eventSeq + 1), firstPlayer)
    : null;
  return {
    ...previous,
    board: {},
    players,
    currentPlayer: firstPlayer,
    firstPlayer,
    winner: null,
    winningLine: [],
    moves: [],
    arcane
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

/**
 * Pass play to the next player still in. In Arcane games this also ticks the
 * statuses and cooldowns of the player whose turn ends (a cube that thaws
 * into a line wins for its owner) and gives the next player their mana.
 */
const passTurn = (state: GameState, board: GameState['board'], players: Player[], events: ArcaneEvent[] = []): GameState => {
  const next = getNextActivePlayer(players, state.currentPlayer);
  if (!state.arcane) return { ...state, board, players, currentPlayer: next };

  const me = players[state.currentPlayer];
  const ended = endTurn(state.arcane, state.currentPlayer, board, me.id);
  const allEvents = [...events, ...ended.events];
  const scoring = scoringBoard(board, ended.arcane);
  for (const key of ended.thawed) {
    const { row, col } = parseCubeKey(key);
    const line = findWinningLine(scoring, row, col, me.id, state.winCondition);
    if (line) {
      return {
        ...state,
        board,
        players,
        winner: players[state.currentPlayer],
        winningLine: line,
        arcane: withEvents(ended.arcane, allEvents)
      };
    }
  }
  return { ...state, board, players, currentPlayer: next, arcane: withEvents(startTurn(ended.arcane, next), allEvents) };
};

type PlaceRecord = Extract<MoveRecord, { type: 'place' | 'move' }>;

/** End the current player's action: declare a win, take a Haste action, or pass the turn. */
const finishTurn = (
  state: GameState,
  board: GameState['board'],
  players: Player[],
  record: PlaceRecord,
  arcane: ArcaneState | null | undefined = state.arcane
): GameState => {
  const { playerId, row, col } = record;
  const line = findWinningLine(scoringBoard(board, arcane), row, col, playerId, state.winCondition);
  const withMove: GameState = { ...state, arcane, moves: [...(state.moves ?? []), record] };
  if (line) {
    return {
      ...withMove,
      board,
      players,
      winner: players[state.currentPlayer],
      winningLine: line,
      arcane: arcane ? withEvents(arcane, []) : arcane
    };
  }
  if (arcane && arcane.turn.extraActions > 0) {
    return {
      ...withMove,
      board,
      players,
      arcane: withEvents({ ...arcane, turn: { ...arcane.turn, extraActions: arcane.turn.extraActions - 1 } }, [])
    };
  }
  return passTurn(withMove, board, players);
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
  if (isFrozen(state.arcane, fromKey)) return fail('FROZEN');
  if (!canLiftCube(state.board, fromKey)) return fail('BREAKS_CONNECTIVITY');

  const lifted = { ...state.board };
  delete lifted[fromKey];
  if (Object.keys(lifted).length > 0 && !touchesAnyCube(to.row, to.col, lifted)) {
    return fail('NOT_TOUCHING');
  }

  const board = { ...lifted, [toKey]: me.id };
  const record: PlaceRecord = { type: 'move', playerId: me.id, row: to.row, col: to.col, fromRow: from.row, fromCol: from.col };
  // A ward travels with its cube
  let arcane = state.arcane;
  if (arcane?.statuses[fromKey]) {
    const statuses = { ...arcane.statuses, [toKey]: arcane.statuses[fromKey] };
    delete statuses[fromKey];
    arcane = { ...arcane, statuses };
  }
  return { ok: true, state: finishTurn(state, board, state.players, record, arcane) };
};

const applySkip = (state: GameState): ActionResult => ({
  ok: true,
  state: passTurn(state, state.board, state.players)
});

/** Arcane: cast a spell card. Never ends the turn. */
const applyCast = (state: GameState, { card, target }: CastAction): ActionResult => {
  const arcane = state.arcane;
  if (!arcane) return fail('NO_SPELLS');
  const me = state.currentPlayer;
  const myId = state.players[me].id;
  if (typeof card !== 'number' || !Number.isInteger(card)) return fail('BAD_ACTION');
  const blocker = castBlocker(arcane, me, card);
  if (blocker) return fail(blocker);

  const spell = SPELLS[arcane.hands[me][card]];
  let key: string | null = null;
  if (spell.target !== 'none') {
    if (!isPosition(target)) return fail('NEEDS_TARGET');
    if (!isValidPosition(target.row, target.col, state.gridSize ?? GRID_SIZE)) return fail('OFF_BOARD');
    key = getCubeKey(target.row as number, target.col as number);
    const owner = state.board[key];
    if (owner === undefined) return fail('NO_CUBE');
    if (spell.target === 'enemy' && owner === myId) return fail('NOT_ENEMY');
    if (spell.target === 'own' && owner !== myId) return fail('NOT_YOUR_CUBE');
    if (spell.target === 'enemy' && isWarded(arcane, key)) return fail('WARDED');
    if (spell.id === 'fireball' && !canLiftCube(state.board, key)) return fail('BREAKS_CONNECTIVITY');
  }

  let next = spendCard(arcane, me, card);
  let board = state.board;
  const owner = key ? state.board[key] : undefined;
  switch (spell.id) {
    case 'fireball': {
      board = { ...state.board };
      delete board[key as string];
      const statuses = { ...next.statuses };
      delete statuses[key as string];
      // Losing a cube to an enemy spell gives a little mana back
      const ownerIndex = state.players.findIndex(p => p.id === owner);
      next = ownerIndex >= 0 ? gainMana({ ...next, statuses }, ownerIndex, 1) : { ...next, statuses };
      break;
    }
    case 'frost':
      next = {
        ...next,
        statuses: { ...next.statuses, [key as string]: { ...next.statuses[key as string], frozen: FROST_TURNS } }
      };
      break;
    case 'ward':
      // +1: the end of this turn already counts down once
      next = {
        ...next,
        statuses: { ...next.statuses, [key as string]: { ...next.statuses[key as string], warded: WARD_TURNS + 1 } }
      };
      break;
    case 'haste':
      next = { ...next, turn: { ...next.turn, extraActions: next.turn.extraActions + 1 } };
      break;
  }

  const event: ArcaneEvent = key
    ? { type: 'cast', spell: spell.id, player: myId, target: key, owner }
    : { type: 'cast', spell: spell.id, player: myId };
  const pos = key ? parseCubeKey(key) : null;
  const record: MoveRecord = pos
    ? { type: 'cast', playerId: myId, spell: spell.id, row: pos.row, col: pos.col }
    : { type: 'cast', playerId: myId, spell: spell.id };
  return {
    ok: true,
    state: { ...state, board, arcane: withEvents(next, [event]), moves: [...(state.moves ?? []), record] }
  };
};

/**
 * Apply one action. `action` is typed loosely on purpose: it may come straight
 * off the network, and every field is checked here before it is trusted.
 */
export const applyAction = (state: GameState, action: unknown): ActionResult => {
  if (!action || typeof action !== 'object') return fail('BAD_ACTION');
  const candidate = action as GameAction;
  if (candidate.type !== 'place' && candidate.type !== 'move' && candidate.type !== 'skip' && candidate.type !== 'cast') {
    return fail('BAD_ACTION');
  }

  const turnError = checkTurn(state, candidate);
  if (turnError) return turnError;

  switch (candidate.type) {
    case 'place': return applyPlace(state, candidate);
    case 'move': return applyMove(state, candidate);
    case 'skip': return applySkip(state);
    case 'cast': return applyCast(state, candidate);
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
    const nextPlayer = getNextActivePlayer(players, player);
    return {
      ...next,
      currentPlayer: nextPlayer,
      arcane: next.arcane ? startTurn(next.arcane, nextPlayer) : next.arcane
    };
  }
  return next;
};
