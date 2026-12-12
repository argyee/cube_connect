/**
 * Keyed one-shot timers. Every timer the server runs (turn deadlines,
 * reconnect grace periods, empty-room deletion) goes through here, so room
 * data stays plain and serialisable, and tests can cancel everything at once.
 *
 * Keys are strings like "turn:ABC123" or "grace:ABC123:2". Scheduling a key
 * that is already pending replaces the old timer.
 */
export interface Scheduler {
  schedule(key: string, delayMs: number, task: () => void): void;
  cancel(key: string): void;
  /** Cancel every pending timer whose key starts with `prefix`. */
  cancelPrefix(prefix: string): void;
  has(key: string): boolean;
  cancelAll(): void;
}

export const createScheduler = (): Scheduler => {
  const timers = new Map<string, NodeJS.Timeout>();

  const cancel = (key: string) => {
    const timeout = timers.get(key);
    if (timeout) {
      clearTimeout(timeout);
      timers.delete(key);
    }
  };

  return {
    schedule(key, delayMs, task) {
      cancel(key);
      const timeout = setTimeout(() => {
        timers.delete(key);
        task();
      }, delayMs);
      // Never keep the process alive just for a game timer
      timeout.unref?.();
      timers.set(key, timeout);
    },
    cancel,
    cancelPrefix(prefix) {
      for (const key of [...timers.keys()]) {
        if (key.startsWith(prefix)) cancel(key);
      }
    },
    has: (key) => timers.has(key),
    cancelAll() {
      for (const key of [...timers.keys()]) cancel(key);
    }
  };
};

/** The scheduler the running server uses. */
export const scheduler = createScheduler();
