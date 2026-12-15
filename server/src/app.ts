/**
 * Builds the HTTP app and the Socket.IO server without starting to listen,
 * so tests can run a real server on a random port.
 */
import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import cors, { type CorsOptions } from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import logger from './utils/logger.ts';
import roomManager from './services/roomManager.ts';
import {
  handleCreateRoom,
  handleJoinRoom,
  handleLeaveRoom,
  handleStartGame,
  handlePlace,
  handleMove,
  handleSkipTurn,
  handleDisconnect,
  handleReconnect,
  handleSetReady,
  handleSetNotReady,
  handleSetTimerEnabled,
  handleSetGameMode,
  handleSetArcane,
  handleCastSpell,
  handlePlayerRemoved,
  handleCursorMove,
  handleSendEmote,
  handlePresence,
  handleVoteRematch
} from './controllers/gameController.ts';
import { registerHandlers, type SocketLike } from './protocol/registerHandlers.ts';
import type { ClientToServerEvents, GameServer, ServerToClientEvents } from './types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistPath = path.join(__dirname, '../client/dist');

const resolveAllowedOrigins = (isDevelopment: boolean): CorsOptions['origin'] => {
  if (isDevelopment) return true; // Allow all origins in development

  const origins = (process.env.ALLOWED_ORIGINS || '').split(',').filter(Boolean);
  if (origins.length > 0) return origins;

  // Without ALLOWED_ORIGINS, fall back to allowing requests so a deploy doesn't
  // break outright, but say so loudly.
  logger.warn('ALLOWED_ORIGINS is not set in production. Falling back to allowing all origins. Set ALLOWED_ORIGINS to a comma-separated list of allowed origins to lock this down.');
  return true;
};

export const createGameServer = () => {
  const isDevelopment = process.env.NODE_ENV !== 'production';
  const allowedOrigins = resolveAllowedOrigins(isDevelopment);
  logger.info(`CORS: ${Array.isArray(allowedOrigins) ? `${allowedOrigins.length} origins allowed` : 'all origins allowed'}`);

  const app = express();
  // Behind a reverse proxy in production
  if (!isDevelopment) app.set('trust proxy', true);

  app.use(cors({ origin: allowedOrigins, credentials: true }));

  // Built client (production)
  app.use(express.static(clientDistPath));

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      activeRooms: roomManager.store.size,
      timestamp: new Date().toISOString()
    });
  });

  // SPA fallback: must come after every other route
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });

  const httpServer = createServer(app);
  const io: GameServer = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: allowedOrigins, methods: ['GET', 'POST'], credentials: true }
  });

  // Players whose reconnect grace period ran out: skip them in the turn order
  const onPlayerRemoved = (event: Parameters<typeof handlePlayerRemoved>[1]) => handlePlayerRemoved(io, event);
  roomManager.on('playerRemoved', onPlayerRemoved);

  // Every message is validated against its schema (protocol/events.ts) and
  // rate limited before a handler runs.
  io.on('connection', (socket) => {
    logger.info(`Player connected: ${socket.id}`);

    registerHandlers(socket as unknown as SocketLike, {
      // Rooms
      createRoom: { category: 'room', handler: (data) => handleCreateRoom(socket, data) },
      joinRoom: { category: 'room', handler: (data, callback) => handleJoinRoom(socket, io, data, callback) },
      leaveRoom: { category: 'room', handler: () => handleLeaveRoom(socket) },
      reconnect: { category: 'room', handler: (data, callback) => handleReconnect(socket, io, data, callback) },
      startGame: { category: 'room', handler: (data) => handleStartGame(socket, io, data) },
      setReady: { category: 'room', handler: (data) => handleSetReady(socket, io, data) },
      setNotReady: { category: 'room', handler: (data) => handleSetNotReady(socket, io, data) },
      setTimerEnabled: { category: 'room', handler: (data) => handleSetTimerEnabled(socket, io, data) },
      setGameMode: { category: 'room', handler: (data) => handleSetGameMode(socket, io, data) },
      setArcane: { category: 'room', handler: (data) => handleSetArcane(socket, io, data) },

      // Game actions. The server checks every one against the shared rules.
      place: { category: 'game', rejectWith: 'invalidMove', handler: (data) => handlePlace(socket, io, data) },
      move: { category: 'game', rejectWith: 'invalidMove', handler: (data) => handleMove(socket, io, data) },
      castSpell: { category: 'game', rejectWith: 'invalidMove', handler: (data) => handleCastSpell(socket, io, data) },
      skipTurn: { category: 'game', handler: (data) => handleSkipTurn(socket, io, data) },
      voteRematch: { category: 'room', handler: (data) => handleVoteRematch(socket, io, data) },

      // Presence
      cursorMove: { category: 'cursor', silentWhenLimited: true, handler: (data) => handleCursorMove(socket, data) },
      sendEmote: { category: 'emote', handler: (data) => handleSendEmote(socket, io, data) },
      presence: { category: 'presence', silentWhenLimited: true, handler: (data) => handlePresence(socket, data) }
    }, logger);

    socket.on('disconnect', () => {
      logger.info(`Player disconnected: ${socket.id}`);
      handleDisconnect(socket, io);
    });
  });

  const close = () =>
    new Promise<void>((resolve) => {
      roomManager.off('playerRemoved', onPlayerRemoved);
      io.close(() => resolve());
    });

  return { app, httpServer, io, close };
};
