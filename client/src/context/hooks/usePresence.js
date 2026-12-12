import { useRef, useState } from 'react';
import { useSocketEvent } from './useLatest.js';

const CURSOR_THROTTLE_MS = 50;

/** Live cursors, last-activity times and emotes of the other players. */
export const usePresence = ({ socket, emitToRoom }) => {
  const [playerCursors, setPlayerCursors] = useState({}); // { playerId: { row, col, timestamp } }
  const [playerActivity, setPlayerActivity] = useState({}); // { playerId: lastActiveTimestamp }
  const [playerEmotes, setPlayerEmotes] = useState([]); // [{ playerId, emote, timestamp, playerName }]
  const lastCursorEmitRef = useRef(0);

  useSocketEvent(socket, 'playerCursorMove', ({ playerId, row, col }) => {
    const now = Date.now();
    setPlayerCursors((prev) => ({ ...prev, [playerId]: { row, col, timestamp: now } }));
    setPlayerActivity((prev) => ({ ...prev, [playerId]: now }));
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

  const sendEmote = (emote) => emitToRoom('sendEmote', { emote });

  return { playerCursors, playerActivity, playerEmotes, sendCursorPosition, sendEmote };
};
