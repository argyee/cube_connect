import React from 'react';
import { PLAYER_COLORS } from '../utils/constants';

const CELL = 64;
const COLS = 20;
const ROWS = 13;

const [BLUE, RED, GREEN, AMBER, PURPLE] = PLAYER_COLORS;

// A game "in progress" around the edges of the table, kept away from the
// centre so it never sits behind the menu. Every cluster is connected, as
// it would be in a real game. [col, row, colour]
const CUBES = [
  // left cluster
  [2, 3, BLUE], [3, 3, RED], [3, 4, BLUE], [4, 4, GREEN], [4, 5, RED],
  [3, 5, AMBER], [3, 6, BLUE], [2, 6, PURPLE], [4, 6, GREEN],
  // right cluster
  [16, 5, RED], [16, 6, BLUE], [15, 6, RED], [16, 7, BLUE], [17, 7, GREEN],
  [16, 8, PURPLE], [15, 8, AMBER],
  // top and bottom, which are what a phone sees
  [11, 0, GREEN], [12, 0, BLUE], [12, 1, RED],
  [8, 11, PURPLE], [9, 11, BLUE], [9, 12, AMBER], [10, 11, RED],
];

/** The board-table backdrop behind the home screen. Purely decorative. */
const HomeBackdrop = () => (
  <div className="cc-backdrop" aria-hidden="true">
    <svg
      className="cc-backdrop__board"
      viewBox={`0 0 ${COLS * CELL} ${ROWS * CELL}`}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <pattern id="cc-cell" width={CELL} height={CELL} patternUnits="userSpaceOnUse">
          <rect x="4" y="4" width={CELL - 8} height={CELL - 8} rx="10" className="cc-backdrop__cell" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#cc-cell)" />
      {CUBES.map(([col, row, color]) => (
        <g key={`${col},${row}`} transform={`translate(${col * CELL + 7} ${row * CELL + 7})`}>
          <rect width={CELL - 14} height={CELL - 14} rx="10" fill={color} />
          <rect x="5" y="4" width={CELL - 24} height="9" rx="4.5" fill="#fff" opacity="0.22" />
        </g>
      ))}
    </svg>
    <div className="cc-backdrop__glow" />
  </div>
);

export default HomeBackdrop;
