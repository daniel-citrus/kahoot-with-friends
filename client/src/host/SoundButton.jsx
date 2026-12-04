import { useSyncExternalStore } from 'react';
import { soundOn, subscribeSound, toggleSound } from './sounds.js';

// Shows a muted speaker until the page has been clicked, since browsers keep sound locked until then.
export function SoundButton() {
  const on = useSyncExternalStore(subscribeSound, soundOn);
  return (
    <button
      type="button"
      aria-label="Sound"
      aria-pressed={on}
      title={on ? 'Sound on (M)' : 'Sound off (M)'}
      onClick={toggleSound}
      className="grid aspect-square place-items-center rounded-full border-2 border-ink/55 bg-paper/70 p-[0.4em] text-[clamp(0.85rem,1.1vw,1.2rem)] hover:border-ink"
    >
      <SpeakerIcon on={on} className="w-[1.35em]" />
    </button>
  );
}

function SpeakerIcon({ on, className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M3 10a1 1 0 0 1 1-1h3.5L12 5v14l-4.5-4H4a1 1 0 0 1-1-1z" fill="currentColor" />
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {on ? (
          <>
            <path d="M15.5 9a4 4 0 0 1 0 6" />
            <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
          </>
        ) : (
          <path d="M16 9.5l5 5m0-5l-5 5" />
        )}
      </g>
    </svg>
  );
}
