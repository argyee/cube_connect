import React, { useState } from 'react';
import { BrowserRouter, useNavigate } from 'react-router-dom';
import { clearGameState } from '../utils/sessionStorage.js';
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
  const [turnTimerSeconds, setTurnTimerSeconds] = useState(60);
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
    game.startLocal(config);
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
    setTurnTimerSeconds,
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
