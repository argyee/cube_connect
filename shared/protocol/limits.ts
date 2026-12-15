/**
 * Limits both sides agree on. The client uses them for its inputs; the server
 * enforces them when it validates incoming socket messages.
 */

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const MIN_CUBES_PER_PLAYER = 8;
export const MAX_CUBES_PER_PLAYER = 20;
export const MIN_WIN_CONDITION = 4;
export const MAX_WIN_CONDITION = 6;
export const MAX_NAME_LENGTH = 20;

/** Room codes are 6 uppercase hexadecimal characters. */
export const ROOM_CODE_PATTERN = /^[0-9A-F]{6}$/;

/** The only emotes players can send. */
export const EMOTES = ['👍', '👎', '😊', '😢', '🤔', '🎉', '😮', '👏'] as const;
export type Emote = (typeof EMOTES)[number];

/**
 * Presence a player shares while they think, in grid squares so every view
 * (2D or 3D) can draw it: the cube they picked up, the square their drag is
 * over, and a ping on a square. A null square clears it.
 */
export const PRESENCE_KINDS = ['select', 'drag', 'ping'] as const;
export type PresenceKind = (typeof PRESENCE_KINDS)[number];
