import logger from './utils/logger.ts';
import roomManager from './services/roomManager.ts';
import { createGameServer } from './app.ts';

const { httpServer, close } = createGameServer();

// Drop lobbies that never started, every hour
const cleanup = setInterval(() => {
  roomManager.cleanupOldRooms();
  logger.debug(`Cleaned up old rooms. Active rooms: ${roomManager.store.size}`);
}, 60 * 60 * 1000);

const PORT = Number(process.env.PORT) || 3001;

httpServer.listen(PORT, () => {
  logger.info(`Cube Connect server running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.warn('SIGTERM received, closing server...');
  clearInterval(cleanup);
  roomManager.reset();
  void close().then(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});
