import roomManager from '../services/roomManager.js';
import logger from '../utils/logger.js';
import { applyAction, removePlayer } from '../../../shared/rules/index.ts';
import { restartTurnTimer, clearTurnTimer } from '../services/turnTimer.js';

// Send the authoritative state to everyone in the room. serverTime lets
// clients correct for clock differences when counting down to turnEndsAt.
const broadcastGameState = (io, roomCode, gameState) => {
  io.to(roomCode).emit('gameStateUpdate', { gameState, serverTime: Date.now() });
};

// Restart (or clear) the turn timer; on expiry the server skips the turn.
const restartTimer = (io, room) => {
  restartTurnTimer(room, (roomCode) => handleTurnExpired(io, roomCode));
};

// The slot of the player behind this socket, or -1. Never trust a slot sent by the client.
const getSocketSlot = (room, socket) => {
  const player = room.players.find(p => p?.socketId === socket.id);
  return player ? player.slot : -1;
};

/**
 * Every game action goes through here: check the sender is in a started game,
 * apply the shared rules as that player, store the result and broadcast it.
 * Rule violations go back to the sender only, as `rejectEvent`.
 */
const runGameAction = (socket, io, roomCode, action, rejectEvent = 'invalidMove') => {
  const room = roomManager.getRoom(roomCode);
  if (!room || !room.started || !room.gameState) {
    logger.warn(`${action.type} attempt in non-started game: ${roomCode}`);
    socket.emit('error', { message: 'Game not started' });
    return;
  }

  const playerSlot = getSocketSlot(room, socket);
  if (playerSlot === -1) {
    logger.warn(`${action.type} from unregistered player in room ${roomCode}`);
    socket.emit('error', { message: 'You are not in this game' });
    return;
  }

  const before = room.gameState;
  const result = applyAction(before, { ...action, player: playerSlot });
  if (!result.ok) {
    logger.debug(`Rejected ${action.type} in ${roomCode} from player ${playerSlot}: ${result.error.code}`);
    socket.emit(rejectEvent, { message: result.error.message, code: result.error.code });
    return;
  }

  room.gameState = result.state;
  logger.debug(`${action.type} in ${roomCode} by player ${playerSlot}`);
  if (room.gameState.winner && !before.winner) {
    logger.info(`Game won in ${roomCode}: ${room.gameState.winner.name}`);
  }

  restartTimer(io, room);
  broadcastGameState(io, roomCode, room.gameState);
};

export const handleTurnExpired = (io, roomCode) => {
  const room = roomManager.getRoom(roomCode);
  if (!room?.started || !room.gameState) return;

  const result = applyAction(room.gameState, { type: 'skip', player: room.gameState.currentPlayer });
  if (!result.ok) return; // game over

  logger.info(`Turn timed out in ${roomCode}: player ${room.gameState.currentPlayer}`);
  room.gameState = result.state;
  restartTimer(io, room);
  broadcastGameState(io, roomCode, room.gameState);
};

export const handleCreateRoom = (socket, { winCondition, playerCount, cubesPerPlayer, playerName }) => {
  logger.info(`Create room request: win=${winCondition}, players=${playerCount}, cubes=${cubesPerPlayer}`);
  const room = roomManager.createRoom(winCondition, playerCount, cubesPerPlayer);
  const result = roomManager.joinRoom(room.code, socket.id, playerName);

  if (result.success) {
    logger.info(`Room created: ${room.code} (player slot ${result.playerSlot})`);
    socket.join(room.code);
    socket.emit('roomCreated', {
      roomCode: room.code,
      maxPlayers: room.maxPlayers,
      cubesPerPlayer: room.cubesPerPlayer
    });
    socket.emit('roomJoined', {
      roomCode: room.code,
      playerSlot: result.playerSlot,
      players: room.players,
      maxPlayers: room.maxPlayers,
      cubesPerPlayer: room.cubesPerPlayer,
      winCondition: room.winCondition
    });
  }
};

export const handleJoinRoom = (socket, io, { roomCode, playerName }, callback) => {
  logger.info(`Join room request: ${roomCode}`);
  const result = roomManager.joinRoom(roomCode, socket.id, playerName);

  if (!result.success) {
    logger.warn(`Failed to join room ${roomCode}: ${result.error}`);
    // Acknowledge failure if callback provided
    if (callback) callback(result.error);
    socket.emit('error', { message: result.error });
    return;
  }

  logger.info(`Player joined room ${roomCode} (slot ${result.playerSlot})`);
  socket.join(roomCode);
  socket.emit('roomJoined', {
    roomCode,
    playerSlot: result.playerSlot,
    players: result.room.players,
    maxPlayers: result.room.maxPlayers,
    cubesPerPlayer: result.room.cubesPerPlayer,
    winCondition: result.room.winCondition
  });

  // Notify other players
  socket.to(roomCode).emit('playerJoined', {
    players: result.room.players
  });

  // Acknowledge success
  if (callback) callback(null, { playerSlot: result.playerSlot });
};

export const handleLeaveRoom = (socket) => {
  logger.info(`Leave room request`);
  const result = roomManager.leaveRoom(socket.id);

  if (result && !result.roomDeleted) {
    logger.info(`Player left room ${result.room.code}`);
    socket.to(result.room.code).emit('playerLeft', {
      players: result.room.players
    });
  } else if (result && result.roomDeleted) {
    logger.info(`Room deleted (was empty): ${result.room?.code}`);
  }

  // Only call socket.leave when we have a valid room code
  if (result && result.room && result.room.code) {
    socket.leave(result.room.code);
  }
};

export const handleStartGame = (socket, io, { roomCode } = {}) => {
  logger.info(`Start game request in room ${roomCode}`);
  const existingRoom = roomManager.getRoom(roomCode);
  if (!existingRoom) {
    socket.emit('error', { message: 'Room not found' });
    return;
  }
  if (getSocketSlot(existingRoom, socket) !== 0) {
    logger.warn(`Non-host attempted to start game in ${roomCode}`);
    socket.emit('error', { message: 'Only the host can start the game' });
    return;
  }

  const result = roomManager.startGame(roomCode);

  if (!result.success) {
    logger.warn(`Failed to start game in ${roomCode}: ${result.error}`);
    socket.emit('error', { message: result.error });
    return;
  }

  logger.info(`Game started in room ${roomCode}`);
  restartTimer(io, existingRoom);
  // Get room to access maxPlayers, cubesPerPlayer, and players
  const room = roomManager.getRoom(roomCode);
  
  // Send individual gameStarted event to each player with their playerSlot
  // This ensures each client knows its own slot for session persistence
  room.players.forEach((player) => {
    logger.info(`Sending gameStarted to player slot ${player.slot} (${player.socketId}) in room ${roomCode}`);
    io.to(player.socketId).emit('gameStarted', {
      gameState: result.gameState,
      roomCode: roomCode,
      playerSlot: player.slot,
      maxPlayers: room.maxPlayers,
      cubesPerPlayer: room.cubesPerPlayer,
      timerEnabled: room.timerEnabled,
      serverTime: Date.now()
    });
  });
};

export const handleSkipTurn = (socket, io, { roomCode } = {}) => {
  runGameAction(socket, io, roomCode, { type: 'skip' }, 'error');
};

export const handlePlace = (socket, io, { roomCode, row, col } = {}) => {
  runGameAction(socket, io, roomCode, { type: 'place', row, col });
};

export const handleMove = (socket, io, { roomCode, from, to } = {}) => {
  runGameAction(socket, io, roomCode, { type: 'move', from, to });
};

export const handleDisconnect = (socket, io) => {
  logger.info(`Disconnect handler triggered`);
  const result = roomManager.leaveRoom(socket.id);

  if (result && !result.roomDeleted) {
    logger.info(`Player disconnected from room ${result.room.code}`);
    io.to(result.room.code).emit('playerLeft', {
      players: result.room.players
    });
  } else if (result && result.roomDeleted) {
    logger.info(`Room deleted after disconnect: ${result.room?.code}`);
  }
};

export const handleReconnect = (socket, io, { roomCode, playerSlot }, callback) => {
  logger.info(`Reconnect request: room ${roomCode}, slot ${playerSlot}`);
  const result = roomManager.reconnectPlayer(roomCode, socket.id, playerSlot);

  if (!result.success) {
    logger.warn(`Failed to reconnect to room ${roomCode}: ${result.error}`);
    // Acknowledge with error
    if (callback) callback(result.error);
    socket.emit('error', { message: result.error });
    return;
  }

  logger.info(`Player reconnected to room ${roomCode}`);
  socket.join(roomCode);
  
  // Acknowledge with success (no error)
  if (callback) callback(null);
  
  socket.emit('roomJoined', {
    roomCode,
    playerSlot: result.playerSlot,
    players: result.room.players,
    maxPlayers: result.room.maxPlayers,
    cubesPerPlayer: result.room.cubesPerPlayer,
    winCondition: result.room.winCondition
  });

  // Notify other players of reconnection
  io.to(roomCode).emit('playerReconnected', {
    playerSlot: result.playerSlot,
    players: result.room.players
  });

  // If game is in progress, send current game state
  if (result.room.gameState) {
    socket.emit('gameStarted', {
      gameState: result.room.gameState,
      roomCode: roomCode,
      playerSlot: result.playerSlot,
      maxPlayers: result.room.maxPlayers,
      cubesPerPlayer: result.room.cubesPerPlayer,
      timerEnabled: result.room.timerEnabled,
      serverTime: Date.now()
    });
  }
};

export const handleSetReady = (socket, io, { roomCode } = {}) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) {
    socket.emit('error', { message: 'Room not found' });
    return;
  }
  // Use the sender's own slot, so players can only change their own ready state
  const playerSlot = getSocketSlot(room, socket);
  if (playerSlot === -1) {
    socket.emit('error', { message: 'You are not in this room' });
    return;
  }
  logger.debug(`Set ready request: room ${roomCode}, slot ${playerSlot}`);
  const result = roomManager.setPlayerReady(roomCode, playerSlot);

  if (!result.success) {
    logger.warn(`Failed to set ready in ${roomCode}: ${result.error}`);
    socket.emit('error', { message: result.error });
    return;
  }

  logger.debug(`Player ${playerSlot} is ready in room ${roomCode}`);
  // Broadcast ready status to all players in room
  io.to(roomCode).emit('playerReady', { playerSlot });
};

export const handleSetNotReady = (socket, io, { roomCode } = {}) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) {
    socket.emit('error', { message: 'Room not found' });
    return;
  }
  // Use the sender's own slot, so players can only change their own ready state
  const playerSlot = getSocketSlot(room, socket);
  if (playerSlot === -1) {
    socket.emit('error', { message: 'You are not in this room' });
    return;
  }
  logger.debug(`Set not ready request: room ${roomCode}, slot ${playerSlot}`);
  const result = roomManager.setPlayerNotReady(roomCode, playerSlot);

  if (!result.success) {
    logger.warn(`Failed to set not ready in ${roomCode}: ${result.error}`);
    socket.emit('error', { message: result.error });
    return;
  }

  logger.debug(`Player ${playerSlot} is not ready in room ${roomCode}`);
  // Broadcast not ready status to all players in room
  io.to(roomCode).emit('playerNotReady', { playerSlot });
};

export const handleSetTimerEnabled = (socket, io, { roomCode, enabled } = {}) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) return;

  if (getSocketSlot(room, socket) !== 0) {
    logger.warn(`Non-host attempted to change timer state in ${roomCode}`);
    socket.emit('error', { message: 'Only the host can change the timer' });
    return;
  }

  room.timerEnabled = enabled === true;
  logger.info(`Host changed timer state to ${room.timerEnabled} in room ${roomCode}`);
  io.to(roomCode).emit('timerStateChanged', { enabled: room.timerEnabled });

  if (room.started && room.gameState) {
    restartTimer(io, room);
    broadcastGameState(io, roomCode, room.gameState);
  }
};

// Called when a disconnected player's grace period runs out and they are removed.
export const handlePlayerRemoved = (io, { roomCode, playerSlot, roomDeleted }) => {
  if (roomDeleted) {
    clearTurnTimer(roomCode);
    return;
  }

  const room = roomManager.getRoom(roomCode);
  if (!room) return;

  io.to(roomCode).emit('playerLeft', { players: room.players });
  if (!room.started || !room.gameState) return;

  const before = room.gameState;
  room.gameState = removePlayer(before, playerSlot);
  if (room.gameState.winner && !before.winner) {
    logger.info(`Game in ${roomCode} won by ${room.gameState.winner.name}: last player remaining`);
  } else if (room.gameState.currentPlayer !== before.currentPlayer) {
    logger.info(`Skipped removed player ${playerSlot} in ${roomCode}`);
  }

  if (room.gameState.currentPlayer !== before.currentPlayer || room.gameState.winner !== before.winner) {
    restartTimer(io, room);
  }
  broadcastGameState(io, roomCode, room.gameState);
};

// Live cursor: relay to the other players in the room
export const handleCursorMove = (socket, { roomCode, row, col }) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) return;
  const playerSlot = getSocketSlot(room, socket);
  if (playerSlot === -1) return;

  socket.to(roomCode).emit('playerCursorMove', { playerId: playerSlot, row, col });
};

// Emote reaction: broadcast to everyone in the room
export const handleSendEmote = (socket, io, { roomCode, emote }) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) return;
  const playerSlot = getSocketSlot(room, socket);
  if (playerSlot === -1) return;

  const playerName = room.players.find(p => p.slot === playerSlot)?.name;
  logger.debug(`Emote sent: player ${playerSlot} (${playerName}) sent ${emote} in room ${roomCode}`);
  io.to(roomCode).emit('playerEmote', {
    playerId: playerSlot,
    emote,
    playerName,
    timestamp: Date.now()
  });
};
