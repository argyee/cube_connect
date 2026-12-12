import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * A ref that always holds the latest value. Socket listeners read through it,
 * so they see current state without being re-subscribed on every render.
 */
export const useLatest = (value) => {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
};

/**
 * Subscribe to a socket event for as long as the component is mounted. The
 * handler can use current state and props freely: it is read through a ref.
 */
export const useSocketEvent = (socket, event, handler) => {
  const handlerRef = useLatest(handler);
  useEffect(() => {
    if (!socket) return undefined;
    const listener = (...args) => handlerRef.current(...args);
    socket.on(event, listener);
    return () => {
      socket.off(event, listener);
    };
  }, [socket, event, handlerRef]);
};
