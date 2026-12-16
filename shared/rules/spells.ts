/**
 * Arcane: the optional spell layer (host-toggled in the lobby).
 *
 * Everyone holds a hand of 3 spell cards dealt from one shared, shuffled
 * deck. On your turn you may cast one card by paying its mana, before your
 * place or move; casting never ends the turn. You gain 1 mana at the start of
 * each of your turns (max 5), and 1 more when an enemy spell burns one of
 * your cubes. A cast card is replaced from the deck straight away.
 *
 * v1 spells (from the design doc): Fireball, Frost Lock, Haste, Ward.
 *
 * Everything here is pure and deterministic: the deck is shuffled with a
 * seeded random number kept in the state, so the server and the tests can
 * replay a game. The server hides the seed and the deck order from players
 * (see publicArcane).
 */
import type { Board, CubeKey } from './types.ts';
import { canLiftCube } from './board.ts';

export const SPELL_IDS = ['fireball', 'frost', 'haste', 'ward'] as const;
export type SpellId = (typeof SPELL_IDS)[number];

export interface SpellInfo {
  id: SpellId;
  name: string;
  cost: number;
  /** Your turns you have to wait before casting this spell again. */
  cooldown: number;
  /** What you tap after picking the card. */
  target: 'enemy' | 'own' | 'none';
  /** The rules, in one line, for the card. */
  text: string;
  icon: string;
}

export const MAX_MANA = 5;
export const HAND_SIZE = 3;
/** A frozen cube stays frozen for this many of its owner's turns. */
export const FROST_TURNS = 2;
/** A ward lasts this many of its owner's turns after the one it was cast in. */
export const WARD_TURNS = 3;

export const SPELLS: Record<SpellId, SpellInfo> = {
  fireball: {
    id: 'fireball',
    name: 'Fireball',
    cost: 3,
    cooldown: 2,
    target: 'enemy',
    text: 'Burn an enemy cube. Only cubes the group can lose without splitting.',
    icon: '🔥'
  },
  frost: {
    id: 'frost',
    name: 'Frost Lock',
    cost: 1,
    cooldown: 0,
    target: 'enemy',
    text: `Freeze an enemy cube for its owner's next ${FROST_TURNS} turns: it can't move or count toward a win.`,
    icon: '❄️'
  },
  haste: {
    id: 'haste',
    name: 'Haste',
    cost: 2,
    cooldown: 3,
    target: 'none',
    text: 'Take a second place or move this turn.',
    icon: '⚡'
  },
  ward: {
    id: 'ward',
    name: 'Ward',
    cost: 1,
    cooldown: 0,
    target: 'own',
    text: `Make one of your cubes immune to spells for ${WARD_TURNS} rounds.`,
    icon: '🛡️'
  }
};

/** Copies of each card in the shared deck. Cast cards go to a discard pile that is reshuffled when the deck runs out. */
export const DECK_COPIES: Record<SpellId, number> = { fireball: 5, frost: 6, haste: 4, ward: 6 };

export const isSpellId = (value: unknown): value is SpellId =>
  typeof value === 'string' && (SPELL_IDS as readonly string[]).includes(value);

export interface CubeStatus {
  /** Owner's turns left frozen. */
  frozen?: number;
  /** Owner's turn ends left warded. */
  warded?: number;
}

/** What happened, so every board view can play the right effect. */
export type ArcaneEvent =
  /** `player` and `owner` are player ids (what the board stores). */
  | { type: 'cast'; spell: SpellId; player: number; target?: CubeKey; owner?: number }
  | { type: 'thaw'; key: CubeKey }
  | { type: 'wardEnd'; key: CubeKey };

export interface ArcaneState {
  /** Seeded random state. Server only: hidden from players. */
  rng?: number;
  /** Cards left to draw, top first. Server only: hidden from players. */
  deck?: SpellId[];
  deckCount: number;
  discard: SpellId[];
  /** Indexed like `players` (the player's index, not their id). */
  mana: number[];
  hands: SpellId[][];
  /** Turns left before a spell can be cast again, per player. */
  cooldowns: Partial<Record<SpellId, number>>[];
  statuses: Record<CubeKey, CubeStatus>;
  /** The current turn: whether a spell was cast, and actions left after this one (Haste). */
  turn: { cast: boolean; extraActions: number };
  /** Events from the last action, and a counter that goes up with each batch. */
  events: ArcaneEvent[];
  eventSeq: number;
}

/** mulberry32: a small, fast seeded random number generator. Returns [0..1), next state. */
const nextRandom = (state: number): [number, number] => {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
};

const shuffle = <T>(items: T[], rng: number): [T[], number] => {
  const out = [...items];
  let state = rng;
  for (let i = out.length - 1; i > 0; i--) {
    const [r, s] = nextRandom(state);
    state = s;
    const j = Math.floor(r * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [out, state];
};

export const buildDeck = (): SpellId[] =>
  SPELL_IDS.flatMap(id => Array.from({ length: DECK_COPIES[id] }, () => id));

/** Draw the top card, reshuffling the discard pile into the deck if it is empty. */
const draw = (arcane: ArcaneState): ArcaneState & { drawn: SpellId | null } => {
  let deck = arcane.deck ?? [];
  let discard = arcane.discard;
  let rng = arcane.rng ?? 1;
  if (deck.length === 0 && discard.length > 0) {
    [deck, rng] = shuffle(discard, rng);
    discard = [];
  }
  if (deck.length === 0) return { ...arcane, drawn: null };
  const [drawn, ...rest] = deck;
  return { ...arcane, deck: rest, deckCount: rest.length, discard, rng, drawn };
};

/** A fresh Arcane state: a shuffled deck and a hand of 3 for every player. */
export const createArcane = (playerCount: number, seed: number): ArcaneState => {
  const [deck, rng] = shuffle(buildDeck(), seed >>> 0);
  const hands: SpellId[][] = Array.from({ length: playerCount }, () => []);
  for (let round = 0; round < HAND_SIZE; round++) {
    for (let p = 0; p < playerCount; p++) {
      const card = deck.shift();
      if (card) hands[p].push(card);
    }
  }
  return {
    rng,
    deck,
    deckCount: deck.length,
    discard: [],
    mana: Array(playerCount).fill(0),
    hands,
    cooldowns: Array.from({ length: playerCount }, () => ({})),
    statuses: {},
    turn: { cast: false, extraActions: 0 },
    events: [],
    eventSeq: 0
  };
};

/** What players may see: no seed and no deck order, so nobody can predict draws. */
export const publicArcane = (arcane: ArcaneState): ArcaneState => {
  const { rng: _rng, deck: _deck, ...rest } = arcane;
  return rest;
};

const capMana = (value: number) => Math.min(MAX_MANA, Math.max(0, value));

/** A player's turn begins: +1 mana and a clean turn. */
export const startTurn = (arcane: ArcaneState, player: number): ArcaneState => ({
  ...arcane,
  mana: arcane.mana.map((m, i) => (i === player ? capMana(m + 1) : m)),
  turn: { cast: false, extraActions: 0 }
});

/**
 * A player's turn ends: their cooldowns tick down, and so do the statuses on
 * their cubes. Cubes that thaw or lose their ward are reported as events.
 * `player` is the player's index, `playerId` what the board stores for them.
 */
export const endTurn = (
  arcane: ArcaneState,
  player: number,
  board: Board,
  playerId: number = player
): { arcane: ArcaneState; thawed: CubeKey[]; events: ArcaneEvent[] } => {
  const cooldowns = arcane.cooldowns.map((cds, i) => {
    if (i !== player) return cds;
    const next: Partial<Record<SpellId, number>> = {};
    for (const [id, left] of Object.entries(cds) as [SpellId, number][]) {
      if (left > 1) next[id] = left - 1;
    }
    return next;
  });

  const statuses: Record<CubeKey, CubeStatus> = {};
  const thawed: CubeKey[] = [];
  const events: ArcaneEvent[] = [];
  for (const [key, status] of Object.entries(arcane.statuses)) {
    if (board[key] === undefined) continue;
    if (board[key] !== playerId) {
      statuses[key] = status;
      continue;
    }
    const next: CubeStatus = {};
    if (status.frozen) {
      if (status.frozen > 1) next.frozen = status.frozen - 1;
      else {
        thawed.push(key);
        events.push({ type: 'thaw', key });
      }
    }
    if (status.warded) {
      if (status.warded > 1) next.warded = status.warded - 1;
      else events.push({ type: 'wardEnd', key });
    }
    if (next.frozen || next.warded) statuses[key] = next;
  }
  return { arcane: { ...arcane, cooldowns, statuses }, thawed, events };
};

export const isFrozen = (arcane: ArcaneState | null | undefined, key: CubeKey): boolean =>
  Boolean(arcane?.statuses[key]?.frozen);

export const isWarded = (arcane: ArcaneState | null | undefined, key: CubeKey): boolean =>
  Boolean(arcane?.statuses[key]?.warded);

/** The board used for win checks: frozen cubes don't count for their owner. */
export const scoringBoard = (board: Board, arcane: ArcaneState | null | undefined): Board => {
  if (!arcane) return board;
  const frozen = Object.keys(arcane.statuses).filter(key => arcane.statuses[key].frozen);
  if (frozen.length === 0) return board;
  const next = { ...board };
  for (const key of frozen) delete next[key];
  return next;
};

/** Pay for a card, start its cooldown, discard it and draw a replacement. */
export const spendCard = (arcane: ArcaneState, player: number, cardIndex: number): ArcaneState => {
  const spell = SPELLS[arcane.hands[player][cardIndex]];
  const hand = arcane.hands[player].filter((_, i) => i !== cardIndex);
  const paid: ArcaneState = {
    ...arcane,
    mana: arcane.mana.map((m, i) => (i === player ? m - spell.cost : m)),
    // +1 because the end of this turn already ticks it once
    cooldowns: arcane.cooldowns.map((cds, i) =>
      i === player && spell.cooldown > 0 ? { ...cds, [spell.id]: spell.cooldown + 1 } : cds
    ),
    discard: [...arcane.discard, spell.id],
    turn: { ...arcane.turn, cast: true }
  };
  const { drawn, ...afterDraw } = draw(paid);
  return {
    ...afterDraw,
    hands: arcane.hands.map((h, i) => (i === player ? (drawn ? [...hand, drawn] : hand) : h))
  };
};

/** Add a player's mana (capped). */
export const gainMana = (arcane: ArcaneState, player: number, amount: number): ArcaneState => ({
  ...arcane,
  mana: arcane.mana.map((m, i) => (i === player ? capMana(m + amount) : m))
});

/** Record the events of one action (replacing the last batch). */
export const withEvents = (arcane: ArcaneState, events: ArcaneEvent[]): ArcaneState =>
  events.length ? { ...arcane, events, eventSeq: arcane.eventSeq + 1 } : arcane.events.length ? { ...arcane, events: [] } : arcane;

/** Why a player can't cast this card right now, or null if they can. */
export const castBlocker = (
  arcane: ArcaneState,
  player: number,
  cardIndex: number
): 'NO_CARD' | 'ALREADY_CAST' | 'NO_MANA' | 'COOLDOWN' | null => {
  const id = arcane.hands[player]?.[cardIndex];
  if (!isSpellId(id)) return 'NO_CARD';
  if (arcane.turn.cast) return 'ALREADY_CAST';
  if ((arcane.mana[player] ?? 0) < SPELLS[id].cost) return 'NO_MANA';
  if ((arcane.cooldowns[player]?.[id] ?? 0) > 0) return 'COOLDOWN';
  return null;
};

/**
 * The cubes a spell can be cast on right now, for highlighting. `playerId` is
 * the caster's id as the board stores it. The rules (applyAction) remain the
 * final check.
 */
export const getSpellTargets = (
  board: Board,
  arcane: ArcaneState | null | undefined,
  playerId: number,
  spell: SpellId
): Set<CubeKey> => {
  const targets = new Set<CubeKey>();
  if (!arcane) return targets;
  const info = SPELLS[spell];
  if (info.target === 'none') return targets;
  for (const [key, owner] of Object.entries(board)) {
    if (info.target === 'own' ? owner !== playerId : owner === playerId) continue;
    if (info.target === 'enemy' && isWarded(arcane, key)) continue;
    if (spell === 'fireball' && !canLiftCube(board, key)) continue;
    targets.add(key);
  }
  return targets;
};
