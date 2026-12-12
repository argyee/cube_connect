import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import logger from '../../utils/logger.js';
import { useSocketEvent } from './useLatest.js';

// VITE_SOCKET_URL if set at build time, otherwise same origin (Express serves
// both the client and Socket.IO).
const getSocketURL = () => {
  if (import.meta.env.VITE_SOCKET_URL) return import.meta.env.VITE_SOCKET_URL;
  const { protocol, hostname, port } = window.location;
  return `${protocol}//${hostname}${port ? `:${port}` : ''}`;
};

/** Waits for `socket` to emit `event`, rejecting on connect_error or timeout. */
export const connectWithTimeout = (socket, timeoutMs) =>
  new Promise((resolve, reject) => {
    let timeoutId;
    const cleanup = () => {
      clearTimeout(timeoutId);
      socket.off('connect', onConnect);
      socket.off('connect_error', onError);
    };
    const onConnect = () => {
      cleanup();
      resolve();
    };
    const onError = (error) => {
      cleanup();
      reject(error);
    };
    socket.once('connect', onConnect);
    socket.once('connect_error', onError);
    socket.connect();
    timeoutId = setTimeout(() => {
      cleanup();
      reject(new Error('Connection timeout'));
    }, timeoutMs);
  });

/**
 * Owns the Socket.IO connection: creates it once (not connected until a room
 * action needs it), tracks connection status and server error messages.
 */
export const useSocket = () => {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState('');

  // Lets actions called before the socket exists wait for it
  const socketRef = useRef(null);
  const readyRef = useRef(null);
  if (!readyRef.current) {
    let resolve;
    const promise = new Promise((r) => {
      resolve = r;
    });
    readyRef.current = { promise, resolve };
  }

  useEffect(() => {
    const url = getSocketURL();
    logger.info('useSocket', `Connecting to socket server: ${url}`);
    const newSocket = io(url, {
      autoConnect: false,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 3,
      timeout: 5000
    });

    // Reconnection events belong to the manager, not the socket
    const onReconnectFailed = () => {
      logger.error('useSocket', 'Socket reconnection failed after all attempts');
      setConnectionError('Could not connect to server');
    };
    newSocket.io.on('reconnect_failed', onReconnectFailed);

    socketRef.current = newSocket;
    setSocket(newSocket);
    readyRef.current.resolve(newSocket);

    return () => {
      newSocket.io.off('reconnect_failed', onReconnectFailed);
      newSocket.close();
    };
  }, []);

  useSocketEvent(socket, 'connect', () => {
    setIsConnected(true);
    setConnectionError('');
    logger.info('useSocket', 'Socket connected');
  });

  useSocketEvent(socket, 'disconnect', (reason) => {
    setIsConnected(false);
    logger.info('useSocket', 'Socket disconnected', { reason });
    // The server closed the connection on purpose: don't reconnect
    if (reason === 'io server disconnect') socket.disconnect();
  });

  useSocketEvent(socket, 'connect_error', (error) => {
    logger.warn('useSocket', 'Socket connection error', { message: error.message });
    setConnectionError('Failed to connect to server');
    setIsConnected(false);
  });

  useSocketEvent(socket, 'error', ({ message }) => {
    setConnectionError(message);
    setTimeout(() => setConnectionError(''), 3000);
  });

  /** Connects if needed; resolves once connected. */
  const connectSocket = useCallback(async () => {
    const activeSocket = socketRef.current ?? (await readyRef.current.promise);
    if (activeSocket.connected) return;
    await connectWithTimeout(activeSocket, 10000);
  }, []);

  return { socket, socketRef, isConnected, connectionError, setConnectionError, connectSocket };
};
