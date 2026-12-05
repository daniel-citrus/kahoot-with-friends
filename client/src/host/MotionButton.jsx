import { useSyncExternalStore } from 'react';
import { animationsOn, getSettings, subscribeSettings, toggleAnimations } from '../anim/index.ts';

// Turns the characters' animations and effects off and on (the A key too). On follows the
// computer's reduce-motion setting, which swaps the jumping and confetti for gentle pulses.
export function MotionButton() {
  useSyncExternalStore(subscribeSettings, getSettings);
  const on = animationsOn();
  return (
    <button
      type="button"
      aria-label="Character animations"
      aria-pressed={on}
      title={on ? 'Animations on (A)' : 'Animations off (A)'}
      onClick={toggleAnimations}
      className="grid aspect-square place-items-center rounded-full border-2 border-ink/55 bg-paper/70 p-[0.4em] text-[clamp(0.85rem,1.1vw,1.2rem)] hover:border-ink"
    >
      <SparkleIcon on={on} className="w-[1.35em]" />
    </button>
  );
}

function SparkleIcon({ on, className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M10 3c.7 4.2 2.3 5.8 6.5 6.5-4.2.7-5.8 2.3-6.5 6.5-.7-4.2-2.3-5.8-6.5-6.5C7.7 8.8 9.3 7.2 10 3z" fill="currentColor" />
      <path d="M17.5 13.5c.4 2 1.1 2.7 3 3-1.9.4-2.6 1.1-3 3-.4-1.9-1.1-2.6-3-3 1.9-.3 2.6-1 3-3z" fill="currentColor" />
      {!on && <path d="M4 20 20 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}
