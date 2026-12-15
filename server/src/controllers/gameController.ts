import roomManager, { roomSettings, type PlayerRemovedEvent } from '../services/roomManager.ts';
import logger from '../utils/logger.ts';
import { applyAction, removePlayer, publicArcane, type GameState } from '../../../shared/rules/index.ts';
import { restartTurnTimer, clearTurnTimer } from '../services/turnTimer.ts';
import type { ClientEventPayload as Payload } from '../protocol/events.ts';
import type { GameServer, GameSocket, Room } from '../types.ts';

type Ack = (error: string | null, data?: { playerSlot: number }) => void;
type GameAction =
  | { type: 'skip' }
  | { type: 'cast'; card: number; target?: { row: number; col: number } }
  | { type: 'place'; row: number; col: number }
  | { type: 'move'; from: { row: number; col: number }; to: { row: number; col: number } };

// What players see: the Arcane deck order and seed stay on the server
export const publicState = (gameState: GameState): GameState =>
  gameState.arcane ? { ...gameState, arcane: publicArcane(gameState.arcane) } : gameState;

// Send the authoritative state to everyone in the room. serverTime lets
// clients correct for clock differences when counting down to turnEndsAt.
const broadcastGameState = (io: GameServer, roomCode: string, gameState: GameState) => {
  io.to(roomCode).emit('gameStateUpdate', { gameState: publicState(gameState), serverTime: Date.now() });
};

// What every client needs to know about a room: its size and the settings the
// game is (or will be) played with
const roomInfo = (room: Room) => {
  const settings = roomSettings(room);
  return {
    roomCode: room.code,
    maxPlayers: room.maxPlayers,
    cubesPerPlayer: settings.cubesPerPlayer,
    settings
  };
};

// Restart (or clear) the turn timer; on expiry the server skips the turn.
const restartTimer = (io: GameServer, room: Room) => {
  restartTurnTimer(room, (roomCode) => handleTurnExpired(io, roomCode));
};

// The slot of the player behind this socket, or -1. Never trust a slot sent by the client.
const getSocketSlot = (room: Room, socket: Pick<GameSocket, 'id'>) => {
  const player = room.players.find(p => p.socketId === socket.id);
  return player ? player.slot : -1;
};

// Tell each player the game (re)started, with their own slot
const sendGameStarted = (io: GameServer, room: Room) => {
  if (!room.gameState) return;
  for (const player of room.players) {
    io.to(player.socketId).emit('gameStarted', {
      ...roomInfo(room),
      gameState: publicState(room.gameState),
      playerSlot: player.slot,
      timerEnabled: room.timerEnabled,
      serverTime: Date.now()
    });
  }
};

// Players who are here right now (not in their reconnect grace period)
const connectedSlots = (room: Room) => room.players.filter(p => !room.disconnected[p.slot]).map(p => p.slot);

/**
 * After a win: start the rematch once every connected player (at least two)
 * has voted for it, otherwise tell everyone where the vote stands.
 */
const checkRematch = (io: GameServer, room: Room) => {
  if (!room.started || !room.gameState?.winner) return;

  const connected = connectedSlots(room);
  room.rematchVotes = room.rematchVotes.filter(slot => room.players.some(p => p.slot === slot));
  const everyoneIn = connected.length >= 2 && connected.every(slot => room.rematchVotes.includes(slot));

  if (!everyoneIn) {
    io.to(room.code).emit('rematchVotes', { votes: room.rematchVotes, needed: connected.length });
    return;
  }

  const result = roomManager.startRematch(room.code);
  if (!result.success) return;
  restartTimer(io, room);
  sendGameStarted(io, room);
};

/**
 * Every game action goes through here: check the sender is in a started game,
 * apply the shared rules as that player, store the result and broadcast it.
 * Rule violations go back to the sender only, as `rejectEvent`.
 */
const runGameAction = (
  socket: GameSocket,
  io: GameServer,
  roomCode: string,
  action: GameAction,
  rejectEvent: 'invalidMove' | 'error' = 'invalidMove'
) => {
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

  // A spell or a Haste action keeps the turn: its countdown carries on
  if (room.gameState.currentPlayer !== before.currentPlayer || room.gameState.winner !== before.winner) {
    restartTimer(io, room);
  }
  broadcastGameState(io, roomCode, room.gameState);
};

export const handleTurnExpired = (io: GameServer, roomCode: string) => {
  const room = roomManager.getRoom(roomCode);
  if (!room?.started || !room.gameState) return;

  const result = applyAction(room.gameState, { type: 'skip', player: room.gameState.currentPlayer });
  if (!result.ok) return; // game over

  logger.info(`Turn timed out in ${roomCode}: player ${room.gameState.currentPlayer}`);
  room.gameState = result.state;
  restartTimer(io, room);
  broadcastGameState(io, roomCode, room.gameState);
};

export const handleCreateRoom = (socket: GameSocket, { winCondition, playerCount, cubesPerPlayer, playerName }: Payload<'createRoom'>) => {
  logger.info(`Create room request: win=${winCondition}, players=${playerCount}, cubes=${cubesPerPlayer}`);
  const room = roomManager.createRoom(winCondition, playerCount, cubesPerPlayer);
  const result = roomManager.joinRoom(room.code, socket.id, playerName);

  if (result.success) {
    logger.info(`Room created: ${room.code} (player slot ${result.playerSlot})`);
    socket.join(room.code);
    socket.emit('roomCreated', roomInfo(room));
    socket.emit('roomJoined', {
      ...roomInfo(room),
      playerSlot: result.playerSlot,
      players: room.players,
      winCondition: roomSettings(room).winCondition
    });
  }
};

export const handleJoinRoom = (socket: GameSocket, io: GameServer, { roomCode, playerName }: Payload<'joinRoom'>, callback?: Ack) => {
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
    ...roomInfo(result.room),
    playerSlot: result.playerSlot,
    players: result.room.players,
    winCondition: roomSettings(result.room).winCondition
  });

  // Notify other players
  socket.to(roomCode).emit('playerJoined', {
    players: result.room.players
  });

  // Acknowledge success
  if (callback) callback(null, { playerSlot: result.playerSlot });
};

export const handleLeaveRoom = (socket: GameSocket) => {
  logger.info(`Leave room request`);
  const result = roomManager.leaveRoom(socket.id);
  if (!result) return;

  logger.info(`Player left room ${result.room.code}`);
  socket.to(result.room.code).emit('playerLeft', { players: result.room.players });
  socket.leave(result.room.code);
};

export const handleStartGame = (socket: GameSocket, io: GameServer, { roomCode }: Payload<'startGame'>) => {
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

  if (existingRoom.players.some(p => !p.ready)) {
    socket.emit('error', { message: 'Everyone must be ready to start' });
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
  sendGameStarted(io, existingRoom);
};

export const handleSkipTurn = (socket: GameSocket, io: GameServer, { roomCode }: Payload<'skipTurn'>) => {
  runGameAction(socket, io, roomCode, { type: 'skip' }, 'error');
};

export const handlePlace = (socket: GameSocket, io: GameServer, { roomCode, row, col }: Payload<'place'>) => {
  runGameAction(socket, io, roomCode, { type: 'place', row, col });
};

export const handleMove = (socket: GameSocket, io: GameServer, { roomCode, from, to }: Payload<'move'>) => {
  runGameAction(socket, io, roomCode, { type: 'move', from, to });
};

export const handleCastSpell = (socket: GameSocket, io: GameServer, { roomCode, card, target }: Payload<'castSpell'>) => {
  runGameAction(socket, io, roomCode, target ? { type: 'cast', card, target } : { type: 'cast', card });
};

export const handleDisconnect = (socket: GameSocket, io: GameServer) => {
  logger.info(`Disconnect handler triggered`);
  const result = roomManager.leaveRoom(socket.id);
  if (!result) return;

  logger.info(`Player disconnected from room ${result.room.code}`);
  io.to(result.room.code).emit('playerLeft', { players: result.room.players });
  checkRematch(io, result.room);
};

export const handleReconnect = (socket: GameSocket, io: GameServer, { roomCode, playerSlot }: Payload<'reconnect'>, callback?: Ack) => {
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
    ...roomInfo(result.room),
    playerSlot: result.playerSlot,
    players: result.room.players,
    winCondition: roomSettings(result.room).winCondition
  });

  // Notify other players of reconnection
  io.to(roomCode).emit('playerReconnected', {
    playerSlot: result.playerSlot,
    players: result.room.players
  });

  // If game is in progress, send current game state
  if (result.room.gameState) {
    socket.emit('gameStarted', {
      ...roomInfo(result.room),
      gameState: publicState(result.room.gameState),
      playerSlot: result.playerSlot,
      timerEnabled: result.room.timerEnabled,
      serverTime: Date.now()
    });
  }
  // A finished game: the returning player changes who the vote is waiting for
  checkRematch(io, result.room);
};

export const handleSetReady = (socket: GameSocket, io: GameServer, { roomCode }: Payload<'setReady'>) => {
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

export const handleSetNotReady = (socket: GameSocket, io: GameServer, { roomCode }: Payload<'setNotReady'>) => {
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

export const handleSetTimerEnabled = (socket: GameSocket, io: GameServer, { roomCode, enabled }: Payload<'setTimerEnabled'>) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) return;

  if (getSocketSlot(room, socket) !== 0) {
    logger.warn(`Non-host attempted to change timer state in ${roomCode}`);
    socket.emit('error', { message: 'Only the host can change the timer' });
    return;
  }

  if (!enabled && roomSettings(room).timerLocked) {
    socket.emit('error', { message: 'The timer is always on in this mode' });
    return;
  }

  room.timerEnabled = enabled;
  logger.info(`Host changed timer state to ${room.timerEnabled} in room ${roomCode}`);
  io.to(roomCode).emit('timerStateChanged', { enabled: room.timerEnabled });

  if (room.started && room.gameState) {
    restartTimer(io, room);
    broadcastGameState(io, roomCode, room.gameState);
  }
};

// The host picks Classic, Quick or Blitz in the lobby
export const handleSetGameMode = (socket: GameSocket, io: GameServer, { roomCode, mode }: Payload<'setGameMode'>) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) {
    socket.emit('error', { message: 'Room not found' });
    return;
  }
  if (getSocketSlot(room, socket) !== 0) {
    logger.warn(`Non-host attempted to change the mode in ${roomCode}`);
    socket.emit('error', { message: 'Only the host can change the mode' });
    return;
  }

  const result = roomManager.setGameMode(roomCode, mode);
  if (!result.success) {
    socket.emit('error', { message: result.error });
    return;
  }
  io.to(roomCode).emit('roomSettingsChanged', { settings: result.settings });
};

// The host switches spells (Arcane) on or off in the lobby
export const handleSetArcane = (socket: GameSocket, io: GameServer, { roomCode, enabled }: Payload<'setArcane'>) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) {
    socket.emit('error', { message: 'Room not found' });
    return;
  }
  if (getSocketSlot(room, socket) !== 0) {
    logger.warn(`Non-host attempted to change spells in ${roomCode}`);
    socket.emit('error', { message: 'Only the host can change spells' });
    return;
  }

  const result = roomManager.setArcane(roomCode, enabled);
  if (!result.success) {
    socket.emit('error', { message: result.error });
    return;
  }
  io.to(roomCode).emit('roomSettingsChanged', { settings: result.settings });
};

// Called when a disconnected player's grace period runs out and they are removed.
export const handlePlayerRemoved = (io: GameServer, { roomCode, playerSlot, roomDeleted }: PlayerRemovedEvent) => {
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
  checkRematch(io, room);
};

export const handleVoteRematch = (socket: GameSocket, io: GameServer, { roomCode, vote }: Payload<'voteRematch'>) => {
  const room = roomManager.getRoom(roomCode);
  if (!room?.started || !room.gameState) {
    socket.emit('error', { message: 'Game not started' });
    return;
  }
  const playerSlot = getSocketSlot(room, socket);
  if (playerSlot === -1) {
    socket.emit('error', { message: 'You are not in this game' });
    return;
  }
  if (!room.gameState.winner) {
    socket.emit('error', { message: 'The game is still going' });
    return;
  }

  room.rematchVotes = room.rematchVotes.filter(slot => slot !== playerSlot);
  if (vote) room.rematchVotes.push(playerSlot);
  logger.info(`Player ${playerSlot} ${vote ? 'wants' : 'no longer wants'} a rematch in ${roomCode}`);
  checkRematch(io, room);
};

// Live cursor: relay to the other players in the room
export const handleCursorMove = (socket: GameSocket, { roomCode, row, col }: Payload<'cursorMove'>) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) return;
  const playerSlot = getSocketSlot(room, socket);
  if (playerSlot === -1) return;

  socket.to(roomCode).emit('playerCursorMove', { playerId: playerSlot, row, col });
};

// Selection, drag square or ping: relay to the other players in the room.
// Squares are grid positions so any board view can draw them.
export const handlePresence = (socket: GameSocket, { roomCode, kind, row, col }: Payload<'presence'>) => {
  const room = roomManager.getRoom(roomCode);
  if (!room) return;
  const playerSlot = getSocketSlot(room, socket);
  if (playerSlot === -1) return;
  // A square needs both coordinates; anything else clears
  const onSquare = row !== null && col !== null;
  socket.to(roomCode).emit('playerPresence', {
    playerId: playerSlot,
    kind,
    row: onSquare ? row : null,
    col: onSquare ? col : null
  });
};

// Emote reaction: broadcast to everyone in the room
export const handleSendEmote = (socket: GameSocket, io: GameServer, { roomCode, emote }: Payload<'sendEmote'>) => {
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
