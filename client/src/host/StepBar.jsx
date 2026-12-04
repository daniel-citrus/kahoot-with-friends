import { useRef } from 'react';
import { useFrame } from '../shared/hooks.js';
import { msLeft } from '../shared/socket.js';

// Fills up as the current screen's time runs out, then the game moves on. Used on the intro, the
// answer and the scoreboard; the question itself has the big ring. Hidden when the screen waits
// for the host instead (0 seconds in setup).
export function StepBar({ clock }) {
  const fill = useRef();
  useFrame(() => {
    if (fill.current) fill.current.style.transform = `scaleX(${1 - msLeft(clock) / clock.durationMs})`;
  });
  if (!clock.timed) return null;
  return (
    <div className="mx-auto h-3.5 w-[min(80%,900px)] overflow-hidden rounded-full border-3 border-ink bg-paper">
      <span ref={fill} className="block h-full origin-left bg-bow" style={{ transform: 'scaleX(0)' }} />
    </div>
  );
}
