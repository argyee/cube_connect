import React from 'react';
import { PLAYER_COLORS } from '../utils/constants';

const CELL = 64;
const SIZE = 20;

const [BLUE, RED, GREEN, AMBER, PURPLE, PINK] = PLAYER_COLORS;

// A game in progress near the front edge of the board: one connected group,
// as the rules require, reaching out to both sides on wide screens.
// [col, row, colour]
const CUBES = [
  [8, 16, BLUE],
  [9, 16, RED],
  [10, 16, BLUE],
  [11, 16, GREEN],
  [9, 17, AMBER],
  [10, 17, RED],
  [11, 17, BLUE],
  [12, 17, PURPLE],
  [7, 17, GREEN],
  [8, 17, PINK],
  [7, 18, RED],
  [10, 18, GREEN],
  [10, 19, PINK],
  [11, 19, BLUE],
  [12, 19, RED],
  [12, 18, AMBER],
  [13, 17, GREEN],
  [6, 18, PURPLE],
  [8, 18, BLUE],
  [8, 19, AMBER],
  [5, 18, BLUE],
  [4, 18, RED],
  [3, 18, GREEN],
  [3, 17, AMBER],
  [2, 17, BLUE],
  [14, 17, RED],
  [15, 17, BLUE],
  [15, 16, PURPLE],
  [16, 16, GREEN],
  [17, 16, RED],
  [16, 15, AMBER],
];

/** The board lying on the table behind the title screen. Purely decorative. */
const HomeBackdrop = () => (
  <div className="cc-board" aria-hidden="true">
    <svg viewBox={`0 0 ${SIZE * CELL} ${SIZE * CELL}`} preserveAspectRatio="xMidYMax slice">
      <defs>
        <pattern id="cc-board-cell" width={CELL} height={CELL} patternUnits="userSpaceOnUse">
          <rect x="3" y="3" width={CELL - 6} height={CELL - 6} rx="8" className="cc-board__cell" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#cc-board-cell)" />
      {CUBES.map(([col, row, color]) => (
        <g key={`${col},${row}`} className="cc-board__cube" transform={`translate(${col * CELL + 7} ${row * CELL + 7})`}>
          <rect width={CELL - 14} height={CELL - 14} rx="9" fill={color} />
          <rect x="4" y="4" width={CELL - 22} height="10" rx="5" fill="#fff" opacity="0.2" />
          <rect y={CELL - 22} width={CELL - 14} height="8" rx="4" fill="#000" opacity="0.25" />
        </g>
      ))}
    </svg>
  </div>
);

export default HomeBackdrop;
