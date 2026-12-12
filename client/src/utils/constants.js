import {
  MIN_PLAYERS,
  MAX_PLAYERS,
  MIN_CUBES_PER_PLAYER,
  MAX_CUBES_PER_PLAYER,
  MIN_WIN_CONDITION,
  MAX_WIN_CONDITION
} from '@shared/protocol/limits';

export { GRID_SIZE } from '@shared/rules';

// Player color palette (supports up to 6 players)
export const PLAYER_COLORS = [
  '#3b82f6', // Blue
  '#ef4444', // Red
  '#22c55e', // Green
  '#f59e0b', // Amber
  '#8b5cf6', // Purple
  '#ec4899'  // Pink
];

// Player count and cube limits (shared with the server, which enforces them)
export { MIN_PLAYERS, MAX_PLAYERS, MIN_CUBES_PER_PLAYER, MAX_CUBES_PER_PLAYER };

// Cube count settings
export const INITIAL_CUBES = 14;

// Recommended cube counts based on player count
export const RECOMMENDED_CUBES = {
  2: 20,  // 40 total (10% of 400 squares)
  3: 14,  // 42 total (10.5%)
  4: 12,  // 48 total (12%)
  5: 10,  // 50 total (12.5%)
  6: 10   // 60 total (15%)
};

export const WIN_CONDITIONS = {
  MIN: MIN_WIN_CONDITION,
  MAX: MAX_WIN_CONDITION,
  DEFAULT: 4
};

/**
 * Generate player configuration dynamically based on player count
 * @param {number} count - Number of players (2-6)
 * @param {string[]} names - Optional custom player names
 * @param {number} cubesPerPlayer - Cubes each player gets
 * @returns {Array} Array of player objects
 */
export const generatePlayers = (count, names = [], cubesPerPlayer = INITIAL_CUBES) => {
  if (count < MIN_PLAYERS || count > MAX_PLAYERS) {
    throw new Error(`Player count must be between ${MIN_PLAYERS} and ${MAX_PLAYERS}`);
  }

  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: names[i] || `Player ${i + 1}`,
    color: PLAYER_COLORS[i],
    cubesLeft: cubesPerPlayer
  }));
};
