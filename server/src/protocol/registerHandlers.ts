/**
 * Wires socket events to handlers with validation and rate limiting in front.
 * A message that fails its schema or arrives too fast never reaches a handler.
 */
import { clientEvents, type ClientEventName, type ClientEventPayload } from './events.ts';
import { createRateLimiter, type LimitCategory } from './rateLimit.ts';

// Minimal shape of what we use from a Socket.IO socket (keeps this testable)
export interface SocketLike {
  id: string;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  emit(event: string, ...args: unknown[]): unknown;
}

export interface LoggerLike {
  warn(message: string): unknown;
}

type Callback = (error: string | null, ...rest: unknown[]) => void;

export interface Route<E extends ClientEventName = ClientEventName> {
  category: LimitCategory;
  /** Event used to tell the sender their message was rejected. */
  rejectWith?: 'error' | 'invalidMove';
  /** Drop over-limit messages without telling the sender (cursor updates). */
  silentWhenLimited?: boolean;
  handler: (payload: ClientEventPayload<E>, callback?: Callback) => void;
}

export type Routes = { [E in ClientEventName]?: Route<E> };

export const registerHandlers = (socket: SocketLike, routes: Routes, logger: LoggerLike) => {
  const limiter = createRateLimiter();

  for (const [event, route] of Object.entries(routes) as [ClientEventName, Route][]) {
    const schema = clientEvents[event];
    const rejectWith = route.rejectWith ?? 'error';

    socket.on(event, (raw?: unknown, maybeCallback?: unknown) => {
      const callback = typeof maybeCallback === 'function' ? (maybeCallback as Callback) : undefined;
      const reject = (message: string, code: string) => {
        socket.emit(rejectWith, { message, code });
        callback?.(message);
      };

      if (!limiter.allow(route.category)) {
        if (!route.silentWhenLimited) {
          logger.warn(`Rate limit hit: ${event} from ${socket.id}`);
          reject('Too many requests, slow down', 'RATE_LIMITED');
        }
        return;
      }

      const parsed = schema.safeParse(raw);
      if (!parsed.success) {
        const detail = parsed.error.issues[0]?.message ?? 'Invalid request';
        logger.warn(`Invalid ${event} payload from ${socket.id}: ${detail}`);
        reject(detail, 'INVALID_PAYLOAD');
        return;
      }

      (route.handler as (payload: unknown, callback?: Callback) => void)(parsed.data, callback);
    });
  }
};
