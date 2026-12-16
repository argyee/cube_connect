import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';
const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null;

const subscribe = (fn) => {
  media?.addEventListener?.('change', fn);
  return () => media?.removeEventListener?.('change', fn);
};
const get = () => Boolean(media?.matches);

/** True when the player asked their system for less motion: no shake or particles, effects become short fades. */
export const useReducedMotion = () => useSyncExternalStore(subscribe, get, () => false);
