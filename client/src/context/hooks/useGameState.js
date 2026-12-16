import { useMemo, useReducer } from 'react';
import { createArcane, startTurn } from '@shared/rules';
import { INITIAL_CUBES, WIN_CONDITIONS, GRID_SIZE, generatePlayers } from '../../utils/constants.js';
import logger from '../../utils/logger.js';
import { useSocketEvent } from './useLatest.js';

const defaultPlayers = () => generatePlayers(3, [], INITIAL_CUBES);

export const initialGameState = {
  board: {},
  currentPlayer: 0,
  players: defaultPlayers(),
  selectedCube: null,
  winner: null,
  winningLine: [],
  winCondition: WIN_CONDITIONS.DEFAULT,
  // Squares per side; smaller in Quick and Blitz
  gridSize: GRID_SIZE,
  invalidMoveMessage: '',
  gameStarted: false,
  // Online games: the turn deadline on this device's clock, or null
  turnEndsAt: null,
  // Every place and move, oldest first (online: kept by the server)
  moves: [],
  // Online games: when the game started, on this device's clock, or null
  startedAt: null,
  // Goes up with every game started (first game, rematch, restore), so views
  // that keep per-game state (move history, clock) can start fresh
  gameNumber: 0,
  // Arcane games: mana, spell cards and cube statuses (see shared/rules/spells.ts), else null
  arcane: null
};

// A server-clock time (ms) converted to this device's clock
export const toLocalTime = (serverValue, serverTime, now = Date.now()) => {
  if (typeof serverValue !== 'number') return null;
  const offset = typeof serverTime === 'number' ? serverTime - now : 0;
  return serverValue - offset;
};

// The parts of a server broadcast that need the clock or a default
const fromServer = (gameState, serverTime) => ({
  turnEndsAt: toLocalTime(gameState.turnEndsAt, serverTime),
  startedAt: toLocalTime(gameState.startedAt, serverTime),
  moves: gameState.moves ?? []
});

// Guard against a currentPlayer outside the player list
const safeCurrentPlayer = (gameState) => {
  const { currentPlayer, players } = gameState;
  return typeof currentPlayer === 'number' && players && currentPlayer >= 0 && currentPlayer < players.length
    ? currentPlayer
    : 0;
};

export const gameReducer = (state, action) => {
  switch (action.type) {
    case 'set': {
      const value = typeof action.value === 'function' ? action.value(state[action.key]) : action.value;
      return Object.is(value, state[action.key]) ? state : { ...state, [action.key]: value };
    }
    case 'serverStarted': {
      const { gameState, timing } = action;
      return {
        ...state,
        board: gameState.board,
        currentPlayer: gameState.currentPlayer,
        players: gameState.players,
        winCondition: gameState.winCondition,
        gridSize: gameState.gridSize ?? GRID_SIZE,
        arcane: gameState.arcane ?? null,
        gameStarted: true,
        winner: null,
        winningLine: [],
        selectedCube: null,
        ...timing,
        gameNumber: state.gameNumber + 1
      };
    }
    case 'serverUpdate': {
      const { gameState, timing } = action;
      return {
        ...state,
        board: gameState.board,
        currentPlayer: safeCurrentPlayer(gameState),
        players: gameState.players,
        // Cube selection is local UI state; any new server state ends it
        selectedCube: null,
        winner: gameState.winner || state.winner,
        winningLine: gameState.winningLine || [],
        arcane: gameState.arcane ?? null,
        ...timing
      };
    }
    case 'startLocal': {
      const { config } = action;
      const playerCount = config ? config.players.length : state.players.length;
      return {
        ...state,
        arcane: config?.arcane ? startTurn(createArcane(playerCount, config.seed ?? 1), 0) : null,
        players: config ? config.players : defaultPlayers(),
        winCondition: config ? config.winCondition : state.winCondition,
        gridSize: config?.gridSize ?? GRID_SIZE,
        board: {},
        currentPlayer: 0,
        selectedCube: null,
        winner: null,
        winningLine: [],
        moves: [],
        startedAt: null,
        gameStarted: true,
        gameNumber: state.gameNumber + 1
      };
    }
    case 'reset':
      return {
        ...state,
        board: {},
        currentPlayer: 0,
        players: defaultPlayers(),
        selectedCube: null,
        winner: null,
        winningLine: [],
        invalidMoveMessage: '',
        moves: [],
        startedAt: null,
        arcane: null,
        gameStarted: false
      };
    default:
      return state;
  }
};

const SETTABLE = [
  'board',
  'currentPlayer',
  'players',
  'selectedCube',
  'winner',
  'winningLine',
  'winCondition',
  'invalidMoveMessage',
  'gameStarted',
  'moves',
  'arcane'
];

const setterName = (key) => `set${key[0].toUpperCase()}${key.slice(1)}`;

/**
 * The board and turn state, as one reducer. Online, it follows the server's
 * broadcasts; locally, the Game component drives it through the setters.
 */
export const useGameState = (socket) => {
  const [state, dispatch] = useReducer(gameReducer, initialGameState);

  const actions = useMemo(() => {
    const setters = Object.fromEntries(
      SETTABLE.map((key) => [setterName(key), (value) => dispatch({ type: 'set', key, value })])
    );
    return {
      ...setters,
      startLocal: (config = null) => dispatch({ type: 'startLocal', config }),
      reset: () => dispatch({ type: 'reset' })
    };
  }, []);

  useSocketEvent(socket, 'roomJoined', ({ winCondition }) => {
    if (winCondition) actions.setWinCondition(winCondition);
  });

  // The host picked another mode in the lobby
  useSocketEvent(socket, 'roomSettingsChanged', ({ settings }) => {
    if (settings?.winCondition) actions.setWinCondition(settings.winCondition);
  });

  useSocketEvent(socket, 'gameStarted', ({ gameState, serverTime }) => {
    logger.info('useGameState', 'Game started', { currentPlayer: gameState.currentPlayer });
    dispatch({ type: 'serverStarted', gameState, timing: fromServer(gameState, serverTime) });
  });

  useSocketEvent(socket, 'gameStateUpdate', ({ gameState, serverTime }) => {
    if (safeCurrentPlayer(gameState) !== gameState.currentPlayer) {
      logger.warn('useGameState', 'Adjusting invalid currentPlayer from server', {
        serverCurrentPlayer: gameState.currentPlayer,
        playersLength: gameState.players?.length
      });
    }
    dispatch({ type: 'serverUpdate', gameState, timing: fromServer(gameState, serverTime) });
  });

  useSocketEvent(socket, 'invalidMove', ({ message }) => {
    actions.setInvalidMoveMessage(message);
    setTimeout(() => actions.setInvalidMoveMessage(''), 2000);
  });

  return { ...state, ...actions };
};
