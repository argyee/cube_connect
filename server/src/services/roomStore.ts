/**
 * Where rooms live. The server only talks to this interface, so the in-memory
 * store can later be swapped for one backed by Redis or a database (to let
 * games survive a deploy) without touching the game logic.
 *
 * Rooms are plain data: no timers or sockets inside, see scheduler.ts.
 */
import type { Room } from '../types.ts';

export interface RoomStore {
  get(code: string): Room | undefined;
  has(code: string): boolean;
  save(room: Room): void;
  delete(code: string): void;
  all(): Iterable<Room>;
  readonly size: number;

  /** Which room a connected socket is in. */
  roomCodeForSocket(socketId: string): string | undefined;
  bindSocket(socketId: string, code: string): void;
  unbindSocket(socketId: string): void;

  clear(): void;
}

export class InMemoryRoomStore implements RoomStore {
  #rooms = new Map<string, Room>();
  #socketRooms = new Map<string, string>();

  get(code: string) {
    return this.#rooms.get(code);
  }

  has(code: string) {
    return this.#rooms.has(code);
  }

  save(room: Room) {
    this.#rooms.set(room.code, room);
  }

  delete(code: string) {
    this.#rooms.delete(code);
    for (const [socketId, roomCode] of this.#socketRooms) {
      if (roomCode === code) this.#socketRooms.delete(socketId);
    }
  }

  all() {
    return this.#rooms.values();
  }

  get size() {
    return this.#rooms.size;
  }

  roomCodeForSocket(socketId: string) {
    return this.#socketRooms.get(socketId);
  }

  bindSocket(socketId: string, code: string) {
    this.#socketRooms.set(socketId, code);
  }

  unbindSocket(socketId: string) {
    this.#socketRooms.delete(socketId);
  }

  clear() {
    this.#rooms.clear();
    this.#socketRooms.clear();
  }
}
