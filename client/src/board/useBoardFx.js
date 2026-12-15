import { useEffect, useState } from 'react';
import { diffBoards } from '@shared/view/boardEvents';
import { parseCubeKey } from '@shared/rules';

// How long an effect stays attached to its square. Longer than any animation,
// so a square that re-renders mid-animation doesn't restart or cut it.
const FX_LIFETIME_MS = 700;

let nextFxId = 1;

/**
 * Turns board changes into per-square effects for the 2D board:
 * - place: the cube drops in
 * - glide: a moved cube slides from its old square (dRow, dCol squares away)
 * - settle: a cube you dropped by hand just settles, since it is already there
 *
 * Effects are worked out during render, so the very first frame of the new
 * board already has them (no flash of the cube in its final spot).
 */
export const useBoardFx = (board, { activeDragCube, selectedCube }) => {
  const [prevBoard, setPrevBoard] = useState(board);
  const [fx, setFx] = useState({}); // { cubeKey: { id, kind, dRow, dCol } }
  // The last cube this player dragged, so its drop settles instead of gliding
  const [lastDragged, setLastDragged] = useState(null);
  const [prevDragInput, setPrevDragInput] = useState({ activeDragCube, selectedCube });

  if (prevDragInput.activeDragCube !== activeDragCube || prevDragInput.selectedCube !== selectedCube) {
    setPrevDragInput({ activeDragCube, selectedCube });
    if (activeDragCube) setLastDragged(activeDragCube);
    else if (selectedCube) setLastDragged(null); // a click-move should glide
  }

  if (board !== prevBoard) {
    setPrevBoard(board);
    const events = diffBoards(prevBoard, board);
    if (events.length) {
      const next = {};
      for (const event of events) {
        const id = nextFxId++;
        if (event.type === 'place') {
          next[event.key] = { id, kind: 'place' };
        } else if (event.from === lastDragged || event.from === activeDragCube) {
          next[event.to] = { id, kind: 'settle' };
        } else {
          const from = parseCubeKey(event.from);
          const to = parseCubeKey(event.to);
          next[event.to] = { id, kind: 'glide', dRow: from.row - to.row, dCol: from.col - to.col };
        }
      }
      setFx(next);
      setLastDragged(null);
    } else if (Object.keys(fx).length) {
      setFx({});
    }
  }

  // Drop effects once they have played
  useEffect(() => {
    if (!Object.keys(fx).length) return undefined;
    const timer = setTimeout(() => setFx({}), FX_LIFETIME_MS);
    return () => clearTimeout(timer);
  }, [fx]);

  return fx;
};
