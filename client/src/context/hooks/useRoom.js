import { useState } from 'react';
import { INITIAL_CUBES } from '../../utils/constants.js';
import logger from '../../utils/logger.js';
import { useSocketEvent } from './useLatest.js';

const readyStatusFrom = (players) =>
  Object.fromEntries(players.map((player, index) => [index, player.ready || false]));

/**
 * The online room: who's in it, ready states, room settings, and every
 * message this player sends to it. The server decides everything; this hook
 * only mirrors what it says.
 */
export const useRoom = ({ socket, socketRef, connectSocket }) => {
  const [roomCode, setRoomCode] = useState('');
  const [isInRoom, setIsInRoom] = useState(false);
  const [playerSlot, setPlayerSlot] = useState(null); // 0-5
  const [roomPlayers, setRoomPlayers] = useState([]);
  const [playerReadyStatus, setPlayerReadyStatus] = useState({}); // { slot: boolean }
  const [roomMaxPlayers, setRoomMaxPlayers] = useState(3);
  const [roomCubesPerPlayer, setRoomCubesPerPlayer] = useState(INITIAL_CUBES);
  const [isOnlineMode, setIsOnlineMode] = useState(false);
  const [turnTimerEnabled, setTurnTimerEnabled] = useState(false);
  // Mode and what the game is played with (board size, cubes, win line, turn length)
  const [roomSettings, setRoomSettings] = useState(null);
  // After a win: who wants to play again, and how many players the vote needs
  const [rematch, setRematch] = useState({ votes: [], needed: 0 });

  // --- Server events ---

  const applySettings = (settings) => {
    setRoomSettings(settings);
    setRoomCubesPerPlayer(settings.cubesPerPlayer);
    setTurnTimerEnabled(settings.timerEnabled);
  };

  useSocketEvent(socket, 'roomSettingsChanged', ({ settings }) => {
    logger.info('useRoom', 'Room settings changed', settings);
    applySettings(settings);
  });

  useSocketEvent(socket, 'roomCreated', ({ roomCode: code, maxPlayers, cubesPerPlayer, settings }) => {
    logger.info('useRoom', 'Room created', { code, maxPlayers, cubesPerPlayer });
    setRoomCode(code);
    setIsInRoom(true);
    setPlayerReadyStatus({});
    if (maxPlayers) setRoomMaxPlayers(maxPlayers);
    if (cubesPerPlayer) setRoomCubesPerPlayer(cubesPerPlayer);
    if (settings) applySettings(settings);
  });

  useSocketEvent(socket, 'roomJoined', ({ roomCode: code, playerSlot: slot, players, maxPlayers, cubesPerPlayer, settings }) => {
    logger.info('useRoom', 'Room joined', { code, slot, playerCount: players.length, maxPlayers, cubesPerPlayer });
    setRoomCode(code);
    setPlayerSlot(slot);
    setIsInRoom(true);
    setRoomPlayers(players);
    setPlayerReadyStatus(readyStatusFrom(players));
    if (maxPlayers) setRoomMaxPlayers(maxPlayers);
    if (cubesPerPlayer) setRoomCubesPerPlayer(cubesPerPlayer);
    if (settings) applySettings(settings);
  });

  useSocketEvent(socket, 'playerJoined', ({ players }) => setRoomPlayers(players));
  useSocketEvent(socket, 'playerLeft', ({ players }) => setRoomPlayers(players));
  useSocketEvent(socket, 'playerReconnected', ({ playerSlot: slot, players }) => {
    setRoomPlayers(players);
    logger.info('useRoom', 'Player reconnected', { playerSlot: slot });
  });

  useSocketEvent(socket, 'playerReady', ({ playerSlot: slot }) => {
    setPlayerReadyStatus((prev) => ({ ...prev, [slot]: true }));
  });
  useSocketEvent(socket, 'playerNotReady', ({ playerSlot: slot }) => {
    setPlayerReadyStatus((prev) => ({ ...prev, [slot]: false }));
  });

  useSocketEvent(socket, 'timerStateChanged', ({ enabled }) => {
    logger.info('useRoom', 'Timer state changed', { enabled });
    setTurnTimerEnabled(enabled);
  });

  useSocketEvent(socket, 'gameStarted', ({ timerEnabled, playerSlot: slot, settings }) => {
    if (settings) setRoomSettings(settings);
    if (typeof timerEnabled === 'boolean') setTurnTimerEnabled(timerEnabled);
    if (typeof slot === 'number') setPlayerSlot(slot);
    // A new game (first or rematch) starts with no votes
    setRematch({ votes: [], needed: 0 });
  });

  useSocketEvent(socket, 'rematchVotes', ({ votes, needed }) => setRematch({ votes, needed }));

  // --- Joining and leaving ---

  const requireSocket = () => {
    const active = socketRef.current;
    if (!active) throw new Error('Socket not initialized');
    return active;
  };

  /** Creates a room; resolves with its code. */
  const createRoom = async (winCondition, playerCount = 3, cubesPerPlayer = INITIAL_CUBES, playerName = null) => {
    const active = requireSocket();
    await connectSocket();
    return new Promise((resolve, reject) => {
      const removeListeners = () => {
        clearTimeout(timeoutId);
        active.off('roomCreated', onCreated);
        active.off('error', onError);
      };
      const onCreated = ({ roomCode: code }) => {
        removeListeners();
        setIsOnlineMode(true);
        resolve(code);
      };
      const onError = ({ message }) => {
        removeListeners();
        reject(new Error(message || 'Failed to create room'));
      };
      const timeoutId = setTimeout(() => {
        removeListeners();
        reject(new Error('Room creation timeout'));
      }, 5000);

      // Listen before emitting so the reply can't be missed
      active.once('roomCreated', onCreated);
      active.once('error', onError);
      active.emit('createRoom', { winCondition, playerCount, cubesPerPlayer, playerName });
    });
  };

  /** Joins a lobby; resolves with its code. Errors come back on the ack. */
  const joinRoom = async (code, playerName = null) => {
    const active = requireSocket();
    await connectSocket();
    return new Promise((resolve, reject) => {
      let settled = false;
      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('Room join timeout'));
      }, 5000);

      active.emit('joinRoom', { roomCode: code, playerName }, (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        if (err) {
          reject(new Error(err));
        } else {
          setIsOnlineMode(true);
          resolve(code);
        }
      });
    });
  };

  /** Takes back this player's seat in a started game. */
  const reconnectToGame = (code, slot) =>
    new Promise((resolve, reject) => {
      const active = socketRef.current;
      if (!active) {
        reject(new Error('Socket not connected'));
        return;
      }
      // No answer usually means the room is gone (everyone left)
      const timeoutId = setTimeout(() => reject(new Error('Room no longer exists')), 10000);

      active.emit('reconnect', { roomCode: code, playerSlot: slot }, (error) => {
        clearTimeout(timeoutId);
        if (error) {
          logger.debug('useRoom', 'Reconnect failed (room may not exist)', { roomCode: code, error });
          reject(new Error(error));
        } else {
          logger.info('useRoom', 'Reconnect successful', { roomCode: code, playerSlot: slot });
          setIsOnlineMode(true);
          resolve(true);
        }
      });
    });

  /** Tells the server we're leaving and forgets the room locally. */
  const leaveRoom = () => {
    socket.emit('leaveRoom');
    setIsInRoom(false);
    setRoomCode('');
    setPlayerSlot(null);
    setRoomPlayers([]);
    setRoomSettings(null);
    setIsOnlineMode(false);
  };

  // --- Messages to the room ---

  // Sends only while in an online room
  const emitToRoom = (event, payload = {}) => {
    if (isOnlineMode && socket && roomCode) {
      socket.emit(event, { roomCode, ...payload });
      return true;
    }
    return false;
  };

  const startOnlineGame = () => {
    if (socket && roomCode) socket.emit('startGame', { roomCode });
  };

  const toggleReady = () => {
    if (socket && roomCode && playerSlot !== null) {
      const eventName = playerReadyStatus[playerSlot] ? 'setNotReady' : 'setReady';
      logger.debug('useRoom', 'Emitting ready state change', { eventName, playerSlot, roomCode });
      socket.emit(eventName, { roomCode });
    } else {
      logger.warn('useRoom', 'toggleReady: missing socket, roomCode, or playerSlot', { socket: !!socket, roomCode, playerSlot });
    }
  };

  // Game actions: the server checks them against the shared rules and
  // broadcasts the new state (or answers invalidMove).
  const placeCube = (row, col) => emitToRoom('place', { row, col });

  const moveCube = (fromKey, row, col) => {
    const [fromRow, fromCol] = fromKey.split(',').map(Number);
    emitToRoom('move', { from: { row: fromRow, col: fromCol }, to: { row, col } });
  };

  const skipTurn = () => emitToRoom('skipTurn');

  // Arcane: cast the card at `card` in your hand, on `target` ({ row, col }) if it needs one
  const castSpell = (card, target = null) => emitToRoom('castSpell', target ? { card, target } : { card });

  // Only the host switches spells on or off, before the game starts
  const setArcane = (enabled) => {
    if (playerSlot === 0 && emitToRoom('setArcane', { enabled })) {
      logger.info('useRoom', 'Host switched spells', { enabled });
    }
  };

  // After a win: ask for (or take back) a rematch. It starts once everyone agrees.
  const voteRematch = (vote) => emitToRoom('voteRematch', { vote });

  // Only the host picks the mode, before the game starts; the server enforces it too
  const setGameMode = (mode) => {
    if (playerSlot === 0 && emitToRoom('setGameMode', { mode })) {
      logger.info('useRoom', 'Host changed the mode', { mode });
    }
  };

  // Only the host can change the timer; the server enforces it too
  const setTimerEnabledOnline = (enabled) => {
    if (playerSlot === 0 && emitToRoom('setTimerEnabled', { enabled })) {
      logger.info('useRoom', 'Host changed timer state', { enabled });
    }
  };

  return {
    roomCode,
    isInRoom,
    playerSlot,
    roomPlayers,
    playerReadyStatus,
    roomMaxPlayers,
    roomCubesPerPlayer,
    isOnlineMode,
    setIsOnlineMode,
    turnTimerEnabled,
    setTurnTimerEnabled,
    rematchVotes: rematch.votes,
    rematchNeeded: rematch.needed,
    voteRematch,
    createRoom,
    joinRoom,
    reconnectToGame,
    leaveRoom,
    startOnlineGame,
    toggleReady,
    placeCube,
    moveCube,
    skipTurn,
    castSpell,
    setArcane,
    setTimerEnabledOnline,
    roomSettings,
    setGameMode,
    emitToRoom
  };
};
