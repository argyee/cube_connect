import { useEffect, useState } from 'react';
import {
  saveRoomSession,
  loadRoomSession,
  clearRoomSession,
  saveGameState,
  loadGameState,
  clearGameState
} from '../../utils/sessionStorage.js';
import logger from '../../utils/logger.js';
import { useLatest, useSocketEvent } from './useLatest.js';
import { connectWithTimeout } from './useSocket.js';

const SESSION_MAX_AGE_MS = 10 * 60 * 1000; // matches the server's reconnect grace period

// A game was in progress when the page was last open
const loadResumableSession = () => {
  const savedRoom = loadRoomSession(SESSION_MAX_AGE_MS);
  const savedGame = loadGameState(SESSION_MAX_AGE_MS);
  return savedRoom?.roomCode && savedGame ? savedRoom : null;
};

/**
 * Remembers the current room in localStorage so a refresh or a dropped
 * connection can put the player back in their seat, and tries that once on
 * page load.
 */
export const useSession = ({ socket, room, game, navigate }) => {
  // Socket listeners read the latest room and game state through this
  const latest = useLatest({ room, game, navigate });
  // True from page load until the auto-reconnect attempt finishes, so pages
  // wait for it instead of redirecting (and disconnecting) underneath it
  const [isRestoringSession, setIsRestoringSession] = useState(() => loadResumableSession() !== null);

  // The session for the current room. The seat is only kept once a game has
  // started; before that, rejoining means joining the lobby again.
  const currentSession = (overrides = {}) => {
    const { room: r, game: g } = latest.current;
    return {
      roomCode: r.roomCode,
      playerSlot: g.gameStarted ? r.playerSlot : null,
      playerName: r.roomPlayers?.[r.playerSlot]?.name || null,
      maxPlayers: r.roomMaxPlayers,
      cubesPerPlayer: r.roomCubesPerPlayer,
      winCondition: g.winCondition,
      ...overrides
    };
  };

  const saveGame = (gameState, roomCode) => {
    saveGameState({
      board: gameState.board,
      currentPlayer: gameState.currentPlayer,
      players: gameState.players,
      winner: gameState.winner || null,
      winningLine: gameState.winningLine || [],
      selectedCube: null,
      roomCode
    });
  };

  // A new room replaces any old session (including an intentional-leave marker)
  useSocketEvent(socket, 'roomCreated', () => clearRoomSession());

  useSocketEvent(socket, 'roomJoined', ({ roomCode, playerSlot, players, maxPlayers, cubesPerPlayer, winCondition }) => {
    if (!roomCode) return;
    const session = currentSession({
      roomCode,
      playerSlot: playerSlot ?? null,
      playerName: players?.[playerSlot]?.name || null,
      ...(maxPlayers && { maxPlayers }),
      ...(cubesPerPlayer && { cubesPerPlayer }),
      ...(winCondition && { winCondition })
    });
    saveRoomSession(session);
    logger.info('useSession', 'Room session saved on roomJoined', { roomCode, playerSlot });
  });

  useSocketEvent(socket, 'gameStarted', ({ gameState, roomCode, playerSlot, maxPlayers, cubesPerPlayer }) => {
    const { room: r } = latest.current;
    const code = roomCode || r.roomCode;
    const slot = playerSlot ?? r.playerSlot;
    if (code && slot !== null && slot !== undefined) {
      saveRoomSession({
        roomCode: code,
        playerSlot: slot,
        playerName: null,
        maxPlayers: maxPlayers || r.roomMaxPlayers,
        cubesPerPlayer: cubesPerPlayer || r.roomCubesPerPlayer,
        winCondition: gameState.winCondition
      });
    } else {
      logger.warn('useSession', 'Could not save room session: missing roomCode or playerSlot', { code, slot });
    }
    saveGame({ ...gameState, winner: null, winningLine: [] }, code);
  });

  useSocketEvent(socket, 'gameStateUpdate', ({ gameState }) => {
    saveGame(gameState, latest.current.room.roomCode);
  });

  // Unexpected disconnect: keep the session so the player can rejoin from Home
  useSocketEvent(socket, 'disconnect', () => {
    if (!latest.current.room.roomCode) return;
    const session = currentSession();
    saveRoomSession(session);
    logger.info('useSession', 'Room session saved on disconnect', { roomCode: session.roomCode, playerSlot: session.playerSlot });
  });

  /** Before leaving on purpose: keep rejoin data, but don't auto-reconnect. */
  const saveOnLeave = () => {
    if (!latest.current.room.roomCode) return;
    saveRoomSession(currentSession({ intentionalLeave: true }));
  };

  // On page load: if a game was in progress, take the seat back
  useEffect(() => {
    if (!socket) return undefined;
    let cancelled = false;

    const attemptAutoReconnect = async () => {
      const savedRoom = loadResumableSession();
      if (!savedRoom) {
        setIsRestoringSession(false);
        return;
      }

      logger.info('useSession', 'Attempting auto-reconnect', { roomCode: savedRoom.roomCode, playerSlot: savedRoom.playerSlot });
      try {
        await connectWithTimeout(socket, 5000);
        await new Promise((resolve, reject) => {
          const timeoutId = setTimeout(() => reject(new Error('Reconnect response timeout')), 5000);
          socket.emit('reconnect', { roomCode: savedRoom.roomCode, playerSlot: savedRoom.playerSlot }, (error) => {
            clearTimeout(timeoutId);
            if (error) reject(new Error(error));
            else resolve();
          });
        });
        if (cancelled) return;
        logger.info('useSession', 'Auto-reconnect successful, navigating to game');
        latest.current.room.setIsOnlineMode(true);
        latest.current.navigate(`/game/${savedRoom.roomCode}`, { replace: true });
      } catch (error) {
        if (cancelled) return;
        logger.warn('useSession', 'Auto-reconnect failed, user will need to rejoin manually', error);
        clearRoomSession();
        clearGameState();
      }
      if (!cancelled) setIsRestoringSession(false);
    };

    attemptAutoReconnect();
    return () => {
      cancelled = true;
    };
  }, [socket, latest]);

  return { saveOnLeave, isRestoringSession };
};
