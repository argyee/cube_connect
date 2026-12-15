import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatest, useSocketEvent } from './useLatest.js';

const CURSOR_THROTTLE_MS = 50;
const PING_THROTTLE_MS = 300;
const PING_LIFETIME_MS = 900;

/**
 * Live cursors, last-activity times and emotes of the other players, plus
 * touch-friendly presence: the cube each player has picked up, the square
 * their drag is over, and pings. Everything is in grid squares (row, col),
 * never pixels, so any board view (2D or 3D) can draw it.
 */
export const usePresence = ({ socket, emitToRoom }) => {
  const [playerCursors, setPlayerCursors] = useState({}); // { playerId: { row, col, timestamp } }
  const [playerActivity, setPlayerActivity] = useState({}); // { playerId: lastActiveTimestamp }
  const [playerEmotes, setPlayerEmotes] = useState([]); // [{ playerId, emote, timestamp, playerName }]
  // { playerId: { select: { row, col } | null, drag: { row, col } | null } }
  const [playerPresence, setPlayerPresence] = useState({});
  const [pings, setPings] = useState([]); // [{ id, playerId, row, col }]
  const lastCursorEmitRef = useRef(0);
  const lastPingRef = useRef(0);
  const pingIdRef = useRef(0);
  const pingTimersRef = useRef(new Set());
  const emitRef = useLatest(emitToRoom);

  useEffect(() => {
    const timers = pingTimersRef.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  const markActive = (playerId) => setPlayerActivity((prev) => ({ ...prev, [playerId]: Date.now() }));

  const addPing = useCallback((playerId, row, col) => {
    const id = ++pingIdRef.current;
    setPings((prev) => [...prev, { id, playerId, row, col }]);
    const timer = setTimeout(() => {
      pingTimersRef.current.delete(timer);
      setPings((prev) => prev.filter((p) => p.id !== id));
    }, PING_LIFETIME_MS);
    pingTimersRef.current.add(timer);
  }, []);

  useSocketEvent(socket, 'playerCursorMove', ({ playerId, row, col }) => {
    const now = Date.now();
    setPlayerCursors((prev) => ({ ...prev, [playerId]: { row, col, timestamp: now } }));
    markActive(playerId);
  });

  useSocketEvent(socket, 'playerPresence', ({ playerId, kind, row, col }) => {
    markActive(playerId);
    const square = row === null || col === null ? null : { row, col };
    if (kind === 'ping') {
      if (square) addPing(playerId, row, col);
      return;
    }
    setPlayerPresence((prev) => ({
      ...prev,
      [playerId]: {
        ...prev[playerId],
        [kind]: square
      }
    }));
  });

  useSocketEvent(socket, 'playerEmote', ({ playerId, emote, timestamp, playerName }) => {
    setPlayerEmotes((prev) => [...prev, { playerId, emote, timestamp, playerName }]);
  });

  // At most one cursor update per 50 ms
  const sendCursorPosition = (row, col) => {
    const now = Date.now();
    if (now - lastCursorEmitRef.current < CURSOR_THROTTLE_MS) return;
    if (emitToRoom('cursorMove', { row, col })) lastCursorEmitRef.current = now;
  };

  /** Share the cube you picked up, or the square your drag is over; null clears it. */
  const sendPresence = useCallback(
    (kind, square) => emitRef.current('presence', { kind, row: square?.row ?? null, col: square?.col ?? null }),
    [emitRef]
  );

  /** Ping a square: everyone sees a ripple there, you included. */
  const sendPing = (row, col, myPlayerId) => {
    const now = Date.now();
    if (now - lastPingRef.current < PING_THROTTLE_MS) return;
    lastPingRef.current = now;
    addPing(myPlayerId, row, col);
    emitToRoom('presence', { kind: 'ping', row, col });
  };

  /** Forget selections and drags, e.g. when the turn passes. */
  const clearPresence = useCallback(() => setPlayerPresence({}), []);

  const sendEmote = (emote) => emitToRoom('sendEmote', { emote });

  return {
    playerCursors,
    playerActivity,
    playerEmotes,
    playerPresence,
    pings,
    sendCursorPosition,
    sendPresence,
    sendPing,
    clearPresence,
    sendEmote
  };
};
