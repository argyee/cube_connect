import { useEffect, useRef, useState } from 'react';
import { diffBoards } from '@shared/view/boardEvents';
import { playSound } from './sound';
import { useReducedMotion } from './useReducedMotion';

// How long an effect stays in the list (longer than any effect plays)
const FX_TTL_MS = 2200;
// Fireball's impact lands a moment after the cast (the projectile flies in first).
// The 3D table's fireball and the sound in sound.js are timed to match.
export const FIREBALL_IMPACT_MS = 640;

// On the 3D table a cube takes a moment to land, so its sound waits for it
const LANDING_MS = { place: 640, move: 440, win: 820 };

const SHAKE = { fireball: 6, win: 4 };

let nextId = 1;

/**
 * Watches the game and turns what happened into effects every board view can
 * play: sounds here, screen shake as a CSS class, and a list of recent events
 * for the particle layer of the simple board. The 3D table (`onTable`) plays
 * its own effects and shake, so there only the sounds come from here.
 *
 * Effect: { id, kind, key?, playerId?, owner?, at }
 *   kind: place | move | fireball | frost | haste | ward | thaw | wardEnd | win
 */
export const useGameFx = ({ board, arcane, winner, winningLine, gameNumber, currentPlayer, onTable = false }) => {
  const reducedMotion = useReducedMotion();
  const [events, setEvents] = useState([]);
  const [shake, setShake] = useState(null); // { id, amount }
  const seen = useRef({ gameNumber, eventSeq: arcane?.eventSeq ?? 0, board, winner, currentPlayer });

  useEffect(() => {
    const last = seen.current;
    const fresh = [];
    const push = (e) => fresh.push({ id: nextId++, at: performance.now(), ...e });

    // A new game (or a restore): start counting from here, play nothing
    if (last.gameNumber !== gameNumber) {
      seen.current = { gameNumber, eventSeq: arcane?.eventSeq ?? 0, board, winner, currentPlayer };
      setEvents([]);
      return;
    }

    if (last.board !== board) {
      for (const e of diffBoards(last.board, board)) {
        push(e.type === 'place' ? { kind: 'place', key: e.key, playerId: e.playerId } : { kind: 'move', key: e.to, playerId: e.playerId });
      }
    }
    const seq = arcane?.eventSeq ?? 0;
    if (arcane && seq > last.eventSeq) {
      for (const e of arcane.events) {
        if (e.type === 'cast') push({ kind: e.spell, key: e.target, playerId: e.player, owner: e.owner });
        else push({ kind: e.type, key: e.key });
      }
    }
    if (winner && !last.winner) push({ kind: 'win', playerId: winner.id, line: winningLine });

    seen.current = { gameNumber, eventSeq: seq, board, winner, currentPlayer };
    if (!fresh.length) return;

    // Sounds: one per event, spells over plain moves
    const kinds = new Set(fresh.map(e => e.kind));
    const land = (kind) => {
      if (onTable && !reducedMotion) setTimeout(() => playSound(kind), LANDING_MS[kind]);
      else playSound(kind);
    };
    if (kinds.has('win')) land('win');
    for (const kind of ['fireball', 'frost', 'haste', 'ward', 'thaw', 'wardEnd']) if (kinds.has(kind)) playSound(kind);
    if (!kinds.has('win')) {
      if (kinds.has('place')) land('place');
      else if (kinds.has('move')) land('move');
    }

    // Screen shake: only for the big hits, and never with reduced motion
    if (onTable) return;
    if (!reducedMotion) {
      const big = fresh.find(e => SHAKE[e.kind]);
      if (big) {
        const delay = big.kind === 'fireball' ? FIREBALL_IMPACT_MS : 0;
        setTimeout(() => setShake({ id: big.id, amount: SHAKE[big.kind] }), delay);
      }
    }

    setEvents(prev => [...prev.filter(e => performance.now() - e.at < FX_TTL_MS), ...fresh]);
  }, [board, arcane, winner, winningLine, gameNumber, currentPlayer, reducedMotion, onTable]);

  // Drop old effects
  useEffect(() => {
    if (!events.length) return undefined;
    const timer = setTimeout(() => setEvents(prev => prev.filter(e => performance.now() - e.at < FX_TTL_MS)), FX_TTL_MS);
    return () => clearTimeout(timer);
  }, [events]);

  useEffect(() => {
    if (!shake) return undefined;
    const timer = setTimeout(() => setShake(null), 450);
    return () => clearTimeout(timer);
  }, [shake]);

  return { events, shake, reducedMotion };
};
