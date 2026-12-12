import roomManager from '../services/roomManager.js';
import logger from '../utils/logger.js';
import {
  getCubeKey,
  parseCubeKey,
  touchesAnyCube,
  canMoveCube,
  checkWin,
  isValidPosition,
  isValidCubeKey,
  getNextActivePlayer
} from '../utils/gameLogic.js';
import { restartTurnTimer, clearTurnTimer } from '../services/turnTimer.js';

// Board values are player ids, and player 1 has id 0, so never use a truthy check.
const isOccupied = (board, key) => board[key] !== undefined;

// Send the authoritative state to everyone in the room. serverTime lets
// clients correct for clock differences when counting down to turnEndsAt.
const broadcastGameState = (io, roomCode, gameState) => {
  io.to(roomCode).emit('gameStateUpdate', { gameState, serverTime: Date.now() });
};

// Restart (or clear) the turn timer; on expiry the server skips the turn.
const restartTimer = (io, room) => {
  restartTurnTimer(room, (roomCode) => handleTurnExpired(io, roomCode));
};

export const handleTurnExpired = (io, roomCode) => {
  const room = roomManager.getRoom(roomCode);
  if (!room?.started || !room.gameState || room.gameState.winner) return;

  const gameState = room.gameState;
  logger.info(`Turn timed out in ${roomCode}: player ${gameState.currentPlayer}`);
  gameState.selectedCube = null;
  gameState.currentPlayer = getNextActivePlayer(gameState.players, gameState.currentPlayer);
  restartTimer(io, room);
  broadcastGameState(io, roomCode, gameState);
};

// The slot of the player behind this socket, or -1. Never trust a slot sent by the client.
const getSocketSlot = (room, socket) => {
  const player = room.players.find(p => p?.socketId === socket.id);
  return player ? player.slot : -1;
};

export const handleResetGame = (socket, io, { roomCode }) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) {
    socket.emit('error', { message: 'Room not found' });
    return;
  }

  // Only allow host (player slot 0) to reset
  const playerSlot = room.players.findIndex(p => p?.socketId === socket.id);
  if (playerSlot !== 0) {
    socket.emit('error', { message: 'Only the host can reset the game' });
    return;
  }

  // Reset game state but preserve room and players
  // Keep gameStarted = true to avoid going back to lobby
  const freshPlayers = room.players.map(p => ({
    ...p,
    cubesLeft: room.cubesPerPlayer
  }));

  room.gameState = {
    board: {},
    currentPlayer: 0,
    players: freshPlayers,
    moveCount: 0,
    winCondition: room.winCondition
  };

  logger.info(`Game reset in room ${roomCode} by host`);

  // Broadcast fresh game state to all players
  io.to(roomCode).emit('gameReset', {
    gameState: room.gameState
  });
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

export const handleLeaveRoom = (socket, io) => {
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

export const handleSkipTurn = (socket, io, { roomCode }) => {
  const room = roomManager.getRoom(roomCode);

  if (!room || !room.started) {
    logger.warn(`Skip turn attempt in non-started game: ${roomCode}`);
    socket.emit('error', { message: 'Game not started' });
    return;
  }

  const gameState = room.gameState;
  const player = room.players.find(p => p.socketId === socket.id);

  if (!player) {
    logger.warn(`Skip turn from unregistered player in room ${roomCode}`);
    socket.emit('error', { message: 'You are not in this game' });
    return;
  }

  if (gameState.winner) {
    socket.emit('error', { message: 'Game is over' });
    return;
  }

  // Only the current player can skip their turn
  if (player.slot !== gameState.currentPlayer) {
    logger.debug(`Invalid skip: not player's turn in ${roomCode}`);
    socket.emit('error', { message: "Not your turn" });
    return;
  }

  logger.info(`Turn skipped in ${roomCode}: Player ${player.slot} (${player.name})`);
  
  // Clear any selected cube and advance turn
  gameState.selectedCube = null;
  gameState.currentPlayer = getNextActivePlayer(gameState.players, gameState.currentPlayer);

  roomManager.updateGameState(roomCode, gameState);
  restartTimer(io, room);
  broadcastGameState(io, roomCode, gameState);
};

export const handleMakeMove = (socket, io, { roomCode, row, col, selectedCube } = {}) => {
  const room = roomManager.getRoom(roomCode);

  if (!room || !room.started) {
    logger.warn(`Move attempt in non-started game: ${roomCode}`);
    socket.emit('error', { message: 'Game not started' });
    return;
  }

  const gameState = room.gameState;
  const player = room.players.find(p => p.socketId === socket.id);

  if (!player) {
    logger.warn(`Move from unregistered player in room ${roomCode}`);
    socket.emit('error', { message: 'You are not in this game' });
    return;
  }

  if (gameState.winner) {
    socket.emit('invalidMove', { message: 'Game is over' });
    return;
  }

  // Validate it's the player's turn
  if (player.slot !== gameState.currentPlayer) {
    logger.debug(`Invalid move: wrong turn in ${roomCode}`);
    socket.emit('invalidMove', { message: "Not your turn" });
    return;
  }

  if (!isValidPosition(row, col)) {
    logger.warn(`Invalid move: position [${row}, ${col}] outside the board in ${roomCode}`);
    socket.emit('invalidMove', { message: 'That square is not on the board' });
    return;
  }

  if (selectedCube !== undefined && selectedCube !== null && !isValidCubeKey(selectedCube)) {
    logger.warn(`Invalid move: bad selectedCube ${JSON.stringify(selectedCube)} in ${roomCode}`);
    socket.emit('invalidMove', { message: 'Selected cube is no longer valid' });
    return;
  }

  const key = getCubeKey(row, col);
  const turnBefore = gameState.currentPlayer;
  const playerId = gameState.players[gameState.currentPlayer].id;
  const isMovementPhase = gameState.players[gameState.currentPlayer].cubesLeft === 0;

  // Validate and execute move
  if (isMovementPhase) {
    const moveResult = handleMovementMove(gameState, key, playerId, selectedCube, socket);
    if (!moveResult.valid) return;

    if (moveResult.gameState) {
      gameState.board = moveResult.gameState.board;
      gameState.currentPlayer = moveResult.gameState.currentPlayer;
      gameState.winner = moveResult.gameState.winner;
      gameState.winningLine = moveResult.gameState.winningLine || [];
      gameState.selectedCube = moveResult.gameState.selectedCube || null;
      if (moveResult.gameState.players) {
        gameState.players = moveResult.gameState.players;
      }
      logger.debug(`Movement phase update - currentPlayer=${gameState.currentPlayer}, selectedCube=${gameState.selectedCube}`);
    }
  } else {
    const moveResult = handlePlacementMove(gameState, row, col, key, playerId, socket);
    if (!moveResult.valid) return;

    if (moveResult.gameState) {
      gameState.board = moveResult.gameState.board;
      gameState.currentPlayer = moveResult.gameState.currentPlayer;
      gameState.winner = moveResult.gameState.winner;
      gameState.winningLine = moveResult.gameState.winningLine || [];
      if (moveResult.gameState.players) {
        gameState.players = moveResult.gameState.players;
      }
    }
  }

  logger.debug(`Move in ${roomCode}: [${row}, ${col}] by player ${player.slot}`);

  // Normalize currentPlayer in case of any desync (should never exceed players length)
  if (gameState.players && gameState.players.length > 0) {
    gameState.currentPlayer = gameState.currentPlayer % gameState.players.length;
    if (gameState.currentPlayer < 0) gameState.currentPlayer = 0;
  }

  // Update room state
  roomManager.updateGameState(roomCode, gameState);

  // Log current game state for debugging
  logger.debug(`After move - roomCode=${roomCode}, currentPlayer=${gameState.currentPlayer}, players.length=${gameState.players.length}, board keys=${Object.keys(gameState.board).length}`);

  // A completed move (not just selecting a cube) starts the next turn's clock
  if (gameState.currentPlayer !== turnBefore || gameState.winner) {
    restartTimer(io, room);
  }

  // Broadcast updated game state to all players
  broadcastGameState(io, roomCode, gameState);

  if (gameState.winner) {
    logger.info(`Game won in ${roomCode}: ${gameState.winner.name}`);
  }
};

const handlePlacementMove = (gameState, row, col, key, playerId, socket) => {
  if (isOccupied(gameState.board, key)) {
    socket.emit('invalidMove', { message: 'Square already occupied' });
    return { valid: false };
  }

  const isFirstCubeOfGame = Object.keys(gameState.board).length === 0;
  
  // Debug log to check board state
  logger.debug(`Placement check: row=${row}, col=${col}, key=${key}, boardKeys=${JSON.stringify(Object.keys(gameState.board))}`);
  
  if (!isFirstCubeOfGame && !touchesAnyCube(row, col, gameState.board)) {
    socket.emit('invalidMove', {
      message: 'Must touch an existing cube (horizontally or vertically)'
    });
    return { valid: false };
  }

  const newBoard = { ...gameState.board, [key]: playerId };
  const newPlayers = [...gameState.players];
  newPlayers[gameState.currentPlayer].cubesLeft--;

  const { isWin, winningLine } = checkWin(row, col, playerId, newBoard, gameState.winCondition);
  const winner = isWin ? gameState.players[gameState.currentPlayer] : null;

  return {
    valid: true,
    gameState: {
      board: newBoard,
      players: newPlayers,
      currentPlayer: isWin ? gameState.currentPlayer : getNextActivePlayer(gameState.players, gameState.currentPlayer),
      winner,
      winningLine: isWin ? winningLine : []
    }
  };
};

const handleMovementMove = (gameState, key, playerId, selectedCube, socket) => {
  if (selectedCube) {
    // Ensure the selected cube still exists and belongs to current player
    if (gameState.board[selectedCube] !== playerId) {
      socket.emit('invalidMove', { message: 'Selected cube is no longer valid' });
      return { valid: false };
    }

    if (isOccupied(gameState.board, key)) {
      socket.emit('invalidMove', { message: 'Cannot move to occupied square' });
      return { valid: false };
    }

    // Validate that the selected cube can be moved (doesn't break connectivity)
    if (!canMoveCube(selectedCube, playerId, gameState.board)) {
      socket.emit('invalidMove', {
        message: 'Cannot move this cube - would break connectivity!'
      });
      return { valid: false };
    }

    const { row, col } = parseCubeKey(key);
    
    // Check if destination touches an existing cube (after removing the selected cube)
    const tempBoard = { ...gameState.board };
    delete tempBoard[selectedCube];
    
    // If there are other cubes on the board, the new position must touch one
    if (Object.keys(tempBoard).length > 0 && !touchesAnyCube(row, col, tempBoard)) {
      socket.emit('invalidMove', {
        message: 'Must touch an existing cube (horizontally or vertically)'
      });
      return { valid: false };
    }

    // Create the final board state with the moved cube
    const newBoard = { ...tempBoard, [key]: playerId };

    const { isWin, winningLine } = checkWin(row, col, playerId, newBoard, gameState.winCondition);
    const winner = isWin ? gameState.players[gameState.currentPlayer] : null;

    return {
      valid: true,
      gameState: {
        board: newBoard,
        players: gameState.players,
        currentPlayer: isWin ? gameState.currentPlayer : getNextActivePlayer(gameState.players, gameState.currentPlayer),
        winner,
        winningLine: isWin ? winningLine : [],
        selectedCube: null
      }
    };
  } else {
    if (gameState.board[key] === playerId) {
      // Selecting a cube: validate connectivity before allowing pick-up
      if (!canMoveCube(key, playerId, gameState.board)) {
        socket.emit('invalidMove', {
          message: 'Cannot move this cube - would break connectivity!'
        });
        return { valid: false };
      }

      // Return with updated selectedCube in gameState
      return {
        valid: true,
        gameState: {
          board: gameState.board,
          players: gameState.players,
          currentPlayer: gameState.currentPlayer,
          winner: gameState.winner,
          winningLine: gameState.winningLine || [],
          selectedCube: key
        }
      };
    } else if (isOccupied(gameState.board, key)) {
      socket.emit('invalidMove', { message: "That's not your cube!" });
      return { valid: false };
    } else {
      socket.emit('invalidMove', { message: 'Select one of your cubes to move first' });
      return { valid: false };
    }
  }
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

  const gameState = room.gameState;
  if (!room.started || !gameState || gameState.winner) return;

  const remaining = gameState.players.filter(p => !p.out);
  if (remaining.length === 1) {
    // Last player standing wins
    gameState.winner = remaining[0];
    gameState.winningLine = [];
    gameState.selectedCube = null;
    logger.info(`Game in ${roomCode} won by ${remaining[0].name}: last player remaining`);
  } else if (gameState.currentPlayer === playerSlot) {
    gameState.selectedCube = null;
    gameState.currentPlayer = getNextActivePlayer(gameState.players, playerSlot);
    logger.info(`Skipped removed player ${playerSlot} in ${roomCode}`);
  } else {
    broadcastGameState(io, roomCode, gameState);
    return;
  }

  restartTimer(io, room);
  broadcastGameState(io, roomCode, gameState);
};
