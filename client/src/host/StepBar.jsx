import { useRef } from 'react';
import { useFrame } from '../shared/hooks.js';
import { msLeft } from '../shared/socket.js';

// Fills up as the countdown before a question's answers runs out. The question itself has the big
// ring, and the answer and the scoreboard keep moving until the game does, so they go without.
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
