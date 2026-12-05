import { PauseIcon } from '../shared/PauseIcon.jsx';

// Tells the room the game is paused: the clock stops, so without it the big screen just looks stuck.
// Always there and fading in and out, so pausing and resuming both ease.
export function PausedPill({ paused, className = '' }) {
  return (
    <span
      aria-hidden={!paused}
      className={`inline-flex items-center gap-[0.4em] rounded-full bg-ink px-[0.9em] py-[0.15em] text-[clamp(0.85rem,1.25vw,1.4rem)] font-semibold whitespace-nowrap text-paper transition-opacity duration-200 ${paused ? 'opacity-100' : 'opacity-0'} ${className}`}
    >
      <PauseIcon className="w-[0.8em]" />
      Paused
    </span>
  );
}
