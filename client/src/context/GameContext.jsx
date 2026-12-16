import React, { useState } from 'react';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { clearGameState } from '../utils/sessionStorage.js';
import { DEFAULT_TURN_SECONDS, DEFAULT_MODE } from '@shared/rules';
import App from '../App';
import { GameContext } from './useGame.js';
import { useSocket } from './hooks/useSocket.js';
import { useGameState } from './hooks/useGameState.js';
import { useRoom } from './hooks/useRoom.js';
import { usePresence } from './hooks/usePresence.js';
import { useSession } from './hooks/useSession.js';

/**
 * Puts the game's state in context. Each concern lives in its own hook:
 * - useSocket: the connection and its status
 * - useGameState: board and turns (one reducer)
 * - useRoom: the online room and the messages sent to it
 * - usePresence: other players' cursors and emotes
 * - useSession: remembering the room across refreshes and auto-reconnect
 * Components read everything through useGame(), as before.
 */
export const GameProvider = ({ children }) => {
  const navigate = useNavigate();

  const connection = useSocket();
  const { socket } = connection;
  const game = useGameState(socket);
  const room = useRoom(connection);
  const presence = usePresence({ socket, emitToRoom: room.emitToRoom });
  const session = useSession({ socket, room, game, navigate });

  // Local settings
  const [debugMode, setDebugMode] = useState(false);
  const [showConnectivityHints, setShowConnectivityHints] = useState(true);
  // Local games: the turn length of the chosen mode. Online, the room's mode decides.
  const [localTurnSeconds, setLocalTurnSeconds] = useState(DEFAULT_TURN_SECONDS);
  const [localMode, setLocalMode] = useState(DEFAULT_MODE);
  const gameMode = room.isOnlineMode ? room.roomSettings?.mode ?? DEFAULT_MODE : localMode;
  const turnTimerSeconds = room.isOnlineMode
    ? room.roomSettings?.turnSeconds ?? DEFAULT_TURN_SECONDS
    : localTurnSeconds;
  const [showPlayerCursors, setShowPlayerCursors] = useState(true);

  const leaveRoom = () => {
    if (!socket) return;
    session.saveOnLeave();
    room.leaveRoom();
    game.setGameStarted(false);
    // The room session stays for rejoining; the detailed game state goes
    clearGameState();
  };

  const resetGame = () => {
    game.reset();
    clearGameState();
  };

  const startLocalGame = (config = null) => {
    if (config?.debugMode !== undefined) setDebugMode(config.debugMode);
    setLocalMode(config?.mode ?? DEFAULT_MODE);
    setLocalTurnSeconds(config?.turnSeconds ?? DEFAULT_TURN_SECONDS);
    if (config?.timerEnabled !== undefined) room.setTurnTimerEnabled(config.timerEnabled);
    // Arcane decks are shuffled from a seed; pick a new one for every local game
    game.startLocal(config?.arcane ? { ...config, seed: Math.floor(Math.random() * 2 ** 32) } : config);
    room.setIsOnlineMode(false);
  };

  const value = {
    // Game state
    board: game.board,
    setBoard: game.setBoard,
    currentPlayer: game.currentPlayer,
    setCurrentPlayer: game.setCurrentPlayer,
    players: game.players,
    setPlayers: game.setPlayers,
    selectedCube: game.selectedCube,
    setSelectedCube: game.setSelectedCube,
    winner: game.winner,
    setWinner: game.setWinner,
    winningLine: game.winningLine,
    setWinningLine: game.setWinningLine,
    winCondition: game.winCondition,
    gridSize: game.gridSize,
    gameMode,
    setWinCondition: game.setWinCondition,
    invalidMoveMessage: game.invalidMoveMessage,
    setInvalidMoveMessage: game.setInvalidMoveMessage,
    gameStarted: game.gameStarted,
    setGameStarted: game.setGameStarted,
    turnEndsAt: game.turnEndsAt,
    moves: game.moves,
    setMoves: game.setMoves,
    startedAt: game.startedAt,
    gameNumber: game.gameNumber,
    arcane: game.arcane,
    setArcaneState: game.setArcane,

    // Connection
    socket,
    isConnected: connection.isConnected,
    connectionError: connection.connectionError,
    setConnectionError: connection.setConnectionError,
    connectSocket: connection.connectSocket,
    isRestoringSession: session.isRestoringSession,

    // Room
    roomCode: room.roomCode,
    isInRoom: room.isInRoom,
    playerSlot: room.playerSlot,
    roomPlayers: room.roomPlayers,
    playerReadyStatus: room.playerReadyStatus,
    roomMaxPlayers: room.roomMaxPlayers,
    roomCubesPerPlayer: room.roomCubesPerPlayer,
    isOnlineMode: room.isOnlineMode,
    turnTimerEnabled: room.turnTimerEnabled,
    setTurnTimerEnabled: room.setTurnTimerEnabled,
    roomSettings: room.roomSettings,
    setGameMode: room.setGameMode,
    setArcane: room.setArcane,
    rematchVotes: room.rematchVotes,
    rematchNeeded: room.rematchNeeded,

    // Presence
    playerCursors: presence.playerCursors,
    playerActivity: presence.playerActivity,
    playerEmotes: presence.playerEmotes,
    playerPresence: presence.playerPresence,
    pings: presence.pings,

    // Settings
    debugMode,
    setDebugMode,
    showConnectivityHints,
    setShowConnectivityHints,
    turnTimerSeconds,
    showPlayerCursors,
    setShowPlayerCursors,

    // Actions
    createRoom: room.createRoom,
    joinRoom: room.joinRoom,
    reconnectToGame: room.reconnectToGame,
    leaveRoom,
    toggleReady: room.toggleReady,
    startOnlineGame: room.startOnlineGame,
    placeCube: room.placeCube,
    moveCube: room.moveCube,
    skipTurn: room.skipTurn,
    castSpell: room.castSpell,
    voteRematch: room.voteRematch,
    sendCursorPosition: presence.sendCursorPosition,
    sendPresence: presence.sendPresence,
    sendPing: presence.sendPing,
    clearPresence: presence.clearPresence,
    sendEmote: presence.sendEmote,
    setTimerEnabledOnline: room.setTimerEnabledOnline,
    resetGame,
    startLocalGame
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
};

const AppWrapper = () => (
  <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <GameProvider>
      <App />
    </GameProvider>
  </BrowserRouter>
);

export default AppWrapper;
