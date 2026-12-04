import { useLayoutEffect, useRef } from 'react';

// Calls `callback` on every animation frame while mounted. Used for countdowns, which
// write straight to the DOM instead of re-rendering 60 times a second. A layout effect,
// so the loop stops in the same commit that detaches the refs it writes to.
export function useFrame(callback) {
  const latest = useRef(callback);
  latest.current = callback;
  useLayoutEffect(() => {
    let id;
    const loop = () => {
      latest.current();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
}

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
