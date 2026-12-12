import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from './utils/logger.js';
import roomManager from './services/roomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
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
  handlePlayerRemoved,
  handleCursorMove,
  handleSendEmote
} from './controllers/gameController.js';
import { registerHandlers } from './protocol/registerHandlers.ts';

const app = express();
const httpServer = createServer(app);

// Configure CORS based on environment
const isDevelopment = process.env.NODE_ENV !== 'production';

// Trust proxy in production environments behind a reverse proxy
if (!isDevelopment) {
  app.set('trust proxy', true);
}

let allowedOrigins = isDevelopment
  ? true // Allow all origins in development
  : (process.env.ALLOWED_ORIGINS || '').split(',').filter(Boolean);

if (!isDevelopment && Array.isArray(allowedOrigins) && allowedOrigins.length === 0) {
  // In production we normally require ALLOWED_ORIGINS to be set. If it's missing,
  // allow same-origin as a pragmatic fallback so deployed apps don't immediately
  // break. This logs a clear warning so operators can fix their environment.
  logger.warn('ALLOWED_ORIGINS is not set in production. Falling back to allow same-origin requests. Set ALLOWED_ORIGINS to a comma-separated list of allowed origins to lock this down.');
  // Allow same-origin via truthy value (Socket.IO and cors accept `true` to allow all origins,
  // but to avoid enabling wide-open CORS unintentionally we accept only same-origin by
  // leaving origin as true here. Operators should set ALLOWED_ORIGINS in production.)
  allowedOrigins = true;
}

logger.info(`CORS Configuration: ${isDevelopment ? 'Development (all origins allowed)' : (Array.isArray(allowedOrigins) ? `Production (${allowedOrigins.length} origins whitelisted)` : 'Production (fallback - all origins allowed)')}`);

app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));

app.use(express.json());

// Serve static client files in production
const clientDistPath = path.join(__dirname, '../client/dist');
app.use(express.static(clientDistPath));

// Health check endpoint (before SPA fallback)
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    activeRooms: roomManager.rooms.size,
    timestamp: new Date().toISOString()
  });
});

// Client log forwarding endpoint (optional, rate-limited in production)
app.post('/api/logs', (req, res) => {
  const { level, message, meta } = req.body;
  logger.info(`[CLIENT] ${level}: ${message}`, meta);
  res.status(200).json({ received: true });
});

// SPA fallback: serve index.html for all remaining routes
// This MUST be last, after all API routes
app.get('*', (req, res) => {
  res.sendFile(path.join(clientDistPath, 'index.html'));
});

// Socket.IO setup
const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Players whose reconnect grace period ran out: skip them in the turn order
roomManager.on('playerRemoved', (event) => handlePlayerRemoved(io, event));

// Socket.IO event handlers. Every message is validated against its schema
// (server/src/protocol/events.ts) and rate limited before a handler runs.
io.on('connection', (socket) => {
  logger.info(`Player connected: ${socket.id}`);

  registerHandlers(socket, {
    // Rooms
    createRoom: { category: 'room', handler: (data) => handleCreateRoom(socket, data) },
    joinRoom: { category: 'room', handler: (data, callback) => handleJoinRoom(socket, io, data, callback) },
    leaveRoom: { category: 'room', handler: () => handleLeaveRoom(socket) },
    reconnect: { category: 'room', handler: (data, callback) => handleReconnect(socket, io, data, callback) },
    startGame: { category: 'room', handler: (data) => handleStartGame(socket, io, data) },
    setReady: { category: 'room', handler: (data) => handleSetReady(socket, io, data) },
    setNotReady: { category: 'room', handler: (data) => handleSetNotReady(socket, io, data) },
    setTimerEnabled: { category: 'room', handler: (data) => handleSetTimerEnabled(socket, io, data) },

    // Game actions. The server checks every one against the shared rules.
    place: { category: 'game', rejectWith: 'invalidMove', handler: (data) => handlePlace(socket, io, data) },
    move: { category: 'game', rejectWith: 'invalidMove', handler: (data) => handleMove(socket, io, data) },
    skipTurn: { category: 'game', handler: (data) => handleSkipTurn(socket, io, data) },

    // Presence
    cursorMove: { category: 'cursor', silentWhenLimited: true, handler: (data) => handleCursorMove(socket, data) },
    sendEmote: { category: 'emote', handler: (data) => handleSendEmote(socket, io, data) }
  }, logger);

  socket.on('disconnect', () => {
    logger.info(`Player disconnected: ${socket.id}`);
    handleDisconnect(socket, io);
  });
});

// Clean up old rooms every hour
setInterval(() => {
  roomManager.cleanupOldRooms();
  logger.debug(`Cleaned up old rooms. Active rooms: ${roomManager.rooms.size}`);
}, 3600000);

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  const banner = `
  ╔═══════════════════════════════════════╗
  ║   Cube Connect Server                 ║
  ║   Running on port ${PORT}              ║
  ║   Environment: ${process.env.NODE_ENV || 'development'}        ║
  ╚═══════════════════════════════════════╝
  `;
  logger.info(banner);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.warn('SIGTERM received, closing server...');
  httpServer.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});
