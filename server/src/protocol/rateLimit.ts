/**
 * Per-socket rate limits: a fixed window per category of event. Generous
 * enough that normal play never hits them; they only stop floods.
 */

export interface Limit {
  /** Most events allowed per window. */
  max: number;
  windowMs: number;
}

export const LIMITS = {
  // The client sends at most one cursor update per 50 ms (20/s)
  cursor: { max: 30, windowMs: 1000 },
  // Selections, drag squares and pings; the client sends at most ~10/s
  presence: { max: 20, windowMs: 1000 },
  emote: { max: 5, windowMs: 5000 },
  game: { max: 10, windowMs: 1000 },
  room: { max: 10, windowMs: 10_000 }
} satisfies Record<string, Limit>;

export type LimitCategory = keyof typeof LIMITS;

interface Window {
  start: number;
  count: number;
}

/** Returns a checker for one socket: `allow(category)` is false once over the limit. */
export const createRateLimiter = (limits: Record<LimitCategory, Limit> = LIMITS, now: () => number = Date.now) => {
  const windows = new Map<LimitCategory, Window>();
  return {
    allow(category: LimitCategory): boolean {
      const limit = limits[category];
      const time = now();
      const current = windows.get(category);
      if (!current || time - current.start >= limit.windowMs) {
        windows.set(category, { start: time, count: 1 });
        return true;
      }
      current.count++;
      return current.count <= limit.max;
    }
  };
};
