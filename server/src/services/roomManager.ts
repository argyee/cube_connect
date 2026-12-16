import { EventEmitter } from 'node:events';
import { randomInt } from 'node:crypto';
import { customAlphabet } from 'nanoid';
import { hexadecimalUppercase } from 'nanoid-dictionary';
import logger from '../utils/logger.ts';
import {
  createGame,
  createRematch,
  resolveModeSettings,
  timerOnByDefault,
  DEFAULT_MODE,
  type GameState,
  type GameModeId
} from '../../../shared/rules/index.ts';
import { MIN_PLAYERS, MAX_PLAYERS } from '../../../shared/protocol/limits.ts';
import { InMemoryRoomStore, type RoomStore } from './roomStore.ts';
import { scheduler as defaultScheduler, type Scheduler } from './scheduler.ts';
import type { Room, RoomPlayer, DisconnectedPlayer, RoomSettings } from '../types.ts';

const PLAYER_COLORS = [
  '#3b82f6', // Blue
  '#ef4444', // Red
  '#22c55e', // Green
  '#f59e0b', // Amber
  '#8b5cf6', // Purple
  '#ec4899' // Pink
];

const INITIAL_CUBES = 14;

/** How long a room or a player's seat is kept after everyone/they leave. Matches the client's session timeout. */
export const GRACE_PERIOD_MS = 10 * 60 * 1000;

const generateCode = customAlphabet(hexadecimalUppercase, 6); // 0-9, A-F

const graceKey = (roomCode: string, slot: number) => `grace:${roomCode}:${slot}`;
const deletionKey = (roomCode: string) => `delete:${roomCode}`;

type Failure = { success: false; error: string };
export type JoinResult = { success: true; playerSlot: number; room: Room } | Failure;
export type StartResult = { success: true; gameState: GameState } | Failure;
export type PlayerResult = { success: true; player: RoomPlayer } | Failure;
export type ModeResult = { success: true; settings: RoomSettings } | Failure;

/** What a game in this room is played with: the mode's preset, or the room's own settings for Classic. */
export const roomSettings = (room: Room): RoomSettings => ({
  ...resolveModeSettings(room.mode, {
    cubesPerPlayer: room.cubesPerPlayer || INITIAL_CUBES,
    winCondition: room.winCondition
  }),
  timerEnabled: room.timerEnabled,
  arcane: Boolean(room.arcane)
});
export interface LeaveResult {
  room: Room;
  roomDeleted: false;
  deletionScheduled?: boolean;
  gracePeriod?: boolean;
}
export interface PlayerRemovedEvent {
  roomCode: string;
  playerSlot: number;
  roomDeleted: boolean;
}

interface RoomManagerEvents {
  playerRemoved: [PlayerRemovedEvent];
}

export class RoomManager extends EventEmitter<RoomManagerEvents> {
  readonly store: RoomStore;
  readonly scheduler: Scheduler;

  constructor(store: RoomStore = new InMemoryRoomStore(), scheduler: Scheduler = defaultScheduler) {
    super();
    this.store = store;
    this.scheduler = scheduler;
  }

  generateRoomCode(): string {
    let code;
    do {
      code = generateCode();
    } while (this.store.has(code));
    return code;
  }

  createRoom(winCondition = 4, playerCount = 3, cubesPerPlayer = INITIAL_CUBES): Room {
    const room: Room = {
      code: this.generateRoomCode(),
      winCondition,
      maxPlayers: Math.min(Math.max(playerCount, MIN_PLAYERS), MAX_PLAYERS),
      cubesPerPlayer,
      players: [],
      gameState: null,
      started: false,
      timerEnabled: false,
      mode: DEFAULT_MODE,
      arcane: false,
      createdAt: Date.now(),
      disconnected: {},
      rematchVotes: []
    };
    this.store.save(room);
    logger.info(`Created room ${room.code} (win=${winCondition}, maxPlayers=${room.maxPlayers})`);
    return room;
  }

  joinRoom(roomCode: string, socketId: string, playerName: string | null = null): JoinResult {
    const room = this.store.get(roomCode);
    if (!room) {
      logger.warn(`Attempt to join non-existent room: ${roomCode}`);
      return { success: false, error: 'Room not found' };
    }

    // Someone is (re)joining an empty lobby: keep it
    if (this.scheduler.has(deletionKey(roomCode))) {
      this.scheduler.cancel(deletionKey(roomCode));
      logger.info(`Cancelled scheduled deletion for room ${roomCode} because a player joined`);
    }

    if (room.started) {
      logger.warn(`Attempt to join started game: ${roomCode}`);
      return { success: false, error: 'Game already started' };
    }

    if (room.players.length >= room.maxPlayers) {
      logger.warn(`Attempt to join full room: ${roomCode}`);
      return { success: false, error: 'Room is full' };
    }

    const existingPlayer = room.players.find(p => p.socketId === socketId);
    if (existingPlayer) {
      return { success: true, playerSlot: existingPlayer.slot, room };
    }

    const playerSlot = room.players.length;
    room.players.push({
      socketId,
      slot: playerSlot,
      name: playerName || `Player ${playerSlot + 1}`,
      ready: false
    });
    this.store.bindSocket(socketId, roomCode);
    this.store.save(room);

    logger.info(`Player joined room ${roomCode} as slot ${playerSlot}`);
    return { success: true, playerSlot, room };
  }

  /**
   * A socket left (on purpose or by disconnecting). In a lobby the player is
   * removed at once; in a started game they keep their seat for the grace
   * period so they can reconnect.
   */
  leaveRoom(socketId: string): LeaveResult | null {
    const roomCode = this.store.roomCodeForSocket(socketId);
    if (!roomCode) return null;

    const room = this.store.get(roomCode);
    if (!room) return null;

    const player = room.players.find(p => p.socketId === socketId);
    if (!player) return null;

    this.store.unbindSocket(socketId);

    if (!room.started) {
      room.players = room.players.filter(p => p.socketId !== socketId);
      // Keep slots contiguous
      room.players.forEach((p, idx) => {
        p.slot = idx;
      });
      this.store.save(room);
      logger.info(`Player left room ${roomCode} (pre-start)`);

      // Keep an empty lobby for a while so the code still works if they come back
      if (room.players.length === 0) {
        this.scheduler.schedule(deletionKey(roomCode), GRACE_PERIOD_MS, () => this.#deleteIfEmptyLobby(roomCode));
        return { roomDeleted: false, room, deletionScheduled: true };
      }
      return { roomDeleted: false, room };
    }

    const slot = player.slot;
    const info: DisconnectedPlayer = { socketId, disconnectTime: Date.now(), name: player.name };
    room.disconnected[slot] = info;
    this.store.save(room);
    this.scheduler.schedule(graceKey(roomCode, slot), GRACE_PERIOD_MS, () => this.removeDisconnectedPlayer(roomCode, slot));

    logger.info(`Player ${slot} disconnected from ${roomCode}, grace period started`);
    return { roomDeleted: false, gracePeriod: true, room };
  }

  #deleteIfEmptyLobby(roomCode: string) {
    const room = this.store.get(roomCode);
    if (room && !room.started && room.players.length === 0) {
      this.store.delete(roomCode);
      logger.info(`Deleted empty room ${roomCode} after grace period`);
    }
  }

  /** A disconnected player's grace period ran out: drop them for good. */
  removeDisconnectedPlayer(roomCode: string, playerSlot: number) {
    const room = this.store.get(roomCode);
    if (!room) return;

    this.scheduler.cancel(graceKey(roomCode, playerSlot));
    room.players = room.players.filter(p => p.slot !== playerSlot);
    delete room.disconnected[playerSlot];
    // The game state is updated by the 'playerRemoved' listener (shared rules' removePlayer)
    logger.info(`Removed disconnected player ${playerSlot} from room ${roomCode}`);

    const roomDeleted = room.players.length === 0;
    if (roomDeleted) {
      this.deleteRoom(roomCode);
      logger.info(`Deleted room ${roomCode} after removing last player`);
    } else {
      this.store.save(room);
    }

    this.emit('playerRemoved', { roomCode, playerSlot, roomDeleted });
  }

  /** Give a disconnected player their seat back on a new socket. */
  reconnectPlayer(roomCode: string, socketId: string, playerSlot: number): JoinResult {
    const room = this.store.get(roomCode);
    if (!room) {
      logger.warn(`Reconnect attempt to non-existent room: ${roomCode}`);
      return { success: false, error: 'Room not found' };
    }

    if (!room.disconnected[playerSlot]) {
      logger.warn(`No disconnected data for slot ${playerSlot} in room ${roomCode}`);
      return { success: false, error: 'No disconnected player found for this slot' };
    }

    const player = room.players.find(p => p.slot === playerSlot);
    if (!player) {
      return { success: false, error: 'Player slot was removed due to timeout' };
    }

    this.scheduler.cancel(graceKey(roomCode, playerSlot));
    delete room.disconnected[playerSlot];
    player.socketId = socketId;
    this.store.bindSocket(socketId, roomCode);
    this.store.save(room);

    logger.info(`Player reconnected to room ${roomCode} at slot ${playerSlot}`);
    return { success: true, room, playerSlot };
  }

  getDisconnectedPlayerInfo(roomCode: string, playerSlot: number): DisconnectedPlayer | null {
    return this.store.get(roomCode)?.disconnected[playerSlot] ?? null;
  }

  startGame(roomCode: string): StartResult {
    const room = this.store.get(roomCode);
    if (!room) {
      logger.warn(`Attempt to start non-existent room: ${roomCode}`);
      return { success: false, error: 'Room not found' };
    }

    if (room.players.length < MIN_PLAYERS) {
      return { success: false, error: `Need at least ${MIN_PLAYERS} players to start` };
    }

    if (room.started) {
      return { success: false, error: 'Game already started' };
    }

    // Initialize game state from the joined players, in slot order
    const settings = roomSettings(room);
    const gameState: GameState = {
      ...createGame({
        players: room.players.map((p, i) => ({
          name: p.name,
          color: PLAYER_COLORS[i % PLAYER_COLORS.length]
        })),
        cubesPerPlayer: settings.cubesPerPlayer,
        winCondition: settings.winCondition,
        gridSize: settings.gridSize,
        arcane: settings.arcane,
        seed: randomInt(0, 2 ** 32 - 1)
      }),
      turnEndsAt: null,
      startedAt: Date.now()
    };
    room.gameState = gameState;
    room.started = true;
    this.store.save(room);

    logger.info(`Game started in room ${roomCode} (mode=${room.mode})`);
    return { success: true, gameState };
  }

  /** Same room, same players: a fresh board, and the next player goes first. */
  startRematch(roomCode: string): StartResult {
    const room = this.store.get(roomCode);
    if (!room?.started || !room.gameState) return { success: false, error: 'Game not started' };
    if (!room.gameState.winner) return { success: false, error: 'The game is still going' };

    const gameState: GameState = {
      ...createRematch(room.gameState, roomSettings(room).cubesPerPlayer),
      turnEndsAt: null,
      startedAt: Date.now()
    };
    room.gameState = gameState;
    room.rematchVotes = [];
    this.store.save(room);

    logger.info(`Rematch started in room ${roomCode}, player ${gameState.currentPlayer} first`);
    return { success: true, gameState };
  }

  getRoom(roomCode: string): Room | undefined {
    return this.store.get(roomCode);
  }

  getRoomBySocketId(socketId: string): Room | undefined {
    const roomCode = this.store.roomCodeForSocket(socketId);
    return roomCode ? this.store.get(roomCode) : undefined;
  }

  updateGameState(roomCode: string, gameState: GameState): boolean {
    const room = this.store.get(roomCode);
    if (!room) return false;
    room.gameState = gameState;
    this.store.save(room);
    return true;
  }

  setPlayerReady(roomCode: string, playerSlot: number, ready = true): PlayerResult {
    const room = this.store.get(roomCode);
    if (!room) return { success: false, error: 'Room not found' };

    const player = room.players.find(p => p.slot === playerSlot);
    if (!player) return { success: false, error: 'Player not found' };

    player.ready = ready;
    this.store.save(room);
    logger.debug(`Player ${playerSlot} set ${ready ? 'ready' : 'not ready'} in room ${roomCode}`);
    return { success: true, player };
  }

  /**
   * Pick a mode before the game starts. Quick and Blitz switch the turn timer
   * on, Classic switches it off; the host can still change it afterwards
   * (except in Blitz, where it stays on).
   */
  setGameMode(roomCode: string, mode: GameModeId): ModeResult {
    const room = this.store.get(roomCode);
    if (!room) return { success: false, error: 'Room not found' };
    if (room.started) return { success: false, error: 'The mode can only be changed before the game starts' };

    room.mode = mode;
    room.timerEnabled = timerOnByDefault(mode);
    this.store.save(room);
    logger.info(`Room ${roomCode} switched to ${mode} mode`);
    return { success: true, settings: roomSettings(room) };
  }

  /** Switch spells (Arcane) on or off before the game starts. Works with any mode. */
  setArcane(roomCode: string, enabled: boolean): ModeResult {
    const room = this.store.get(roomCode);
    if (!room) return { success: false, error: 'Room not found' };
    if (room.started) return { success: false, error: 'Spells can only be changed before the game starts' };

    room.arcane = enabled;
    this.store.save(room);
    logger.info(`Room ${roomCode} switched spells ${enabled ? 'on' : 'off'}`);
    return { success: true, settings: roomSettings(room) };
  }

  setPlayerNotReady(roomCode: string, playerSlot: number): PlayerResult {
    return this.setPlayerReady(roomCode, playerSlot, false);
  }

  /** Remove a room and every timer that belongs to it. */
  deleteRoom(roomCode: string) {
    this.store.delete(roomCode);
    this.scheduler.cancel(deletionKey(roomCode));
    this.scheduler.cancelPrefix(`grace:${roomCode}:`);
    this.scheduler.cancel(`turn:${roomCode}`);
  }

  /** Drop lobbies that never started (called periodically). */
  cleanupOldRooms(maxAge = 60 * 60 * 1000) {
    const now = Date.now();
    for (const room of [...this.store.all()]) {
      if (!room.started && now - room.createdAt > maxAge) {
        this.deleteRoom(room.code);
        logger.info(`Cleaned up old room ${room.code}`);
      }
    }
  }

  /** Forget every room and cancel every timer (tests and shutdown). */
  reset() {
    this.store.clear();
    this.scheduler.cancelAll();
  }
}

export default new RoomManager();
