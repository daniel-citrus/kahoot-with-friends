import gsap from 'gsap';
import type { IdleStyle, Personality } from './personalities.ts';
import { rand, vary } from './random.ts';
import type { Mood } from './types.ts';

// What a character does between reactions, on its own layer of the rig so reactions can play over
// it. Each loop starts and ends at rest, and starts after a random pause, so a room full of
// characters breathes out of step instead of in unison. Calm moods barely move; only lively and
// happy ones get the occasional flourish (actor.ts), so big moments stand out.

const STRENGTH: Record<Exclude<Mood, 'still'>, number> = { calm: 0.5, lively: 1, thinking: 0.8, waiting: 1, happy: 1 };

function styleFor(p: Personality, mood: Mood): IdleStyle | 'nervous' | 'ponder' {
  if (mood === 'waiting') return 'nervous';
  if (mood === 'thinking') return 'ponder';
  // Calm keeps gentle styles and quiets everything else down to breathing
  if (mood === 'calm' && !['float', 'lazy', 'sleepy', 'breathe'].includes(p.idle)) return 'breathe';
  return p.idle;
}

/** The idle loop for a character in a mood, ready to play, or null for none. `amp` scales travel. */
export function buildIdle(el: HTMLElement, p: Personality, mood: Mood, amp: number): gsap.core.Timeline | null {
  if (mood === 'still') return null;
  const k = STRENGTH[mood];
  const a = k * amp;
  const slow = 1 / p.tempo;
  const tl = gsap.timeline({ repeat: -1, paused: true, delay: 0.3 + rand(0, 1.2) });
  const rest = (seconds: number) => tl.to({}, { duration: seconds });

  switch (styleFor(p, mood)) {
    case 'breathe': {
      const b = vary(1.2) * slow;
      tl.to(el, { scaleY: 1 + 0.03 * k * p.squish, scaleX: 1 - 0.012 * k, duration: b, ease: 'sine.inOut' }).to(el, {
        scaleY: 1,
        scaleX: 1,
        duration: b,
        ease: 'sine.inOut',
      });
      break;
    }
    case 'float': {
      const b = vary(1.4) * slow;
      tl.to(el, { yPercent: -6 * a, rotation: 2 * k, duration: b, ease: 'sine.inOut' })
        .to(el, { yPercent: 0, rotation: 0, duration: b, ease: 'sine.inOut' })
        .to(el, { yPercent: -5 * a, rotation: -2 * k, duration: b, ease: 'sine.inOut' })
        .to(el, { yPercent: 0, rotation: 0, duration: b, ease: 'sine.inOut' });
      break;
    }
    case 'sway': {
      const b = vary(1.1) * slow;
      tl.to(el, { rotation: 3 * k, duration: b, ease: 'sine.inOut' })
        .to(el, { rotation: -3 * k, duration: b * 2, ease: 'sine.inOut' })
        .to(el, { rotation: 0, duration: b, ease: 'sine.inOut' });
      break;
    }
    case 'bounce': {
      const b = vary(0.2) * slow;
      for (let i = 0; i < 2; i++) {
        tl.to(el, { yPercent: -3.5 * a, duration: b, ease: 'power1.out' })
          .to(el, { yPercent: 0, duration: b, ease: 'power1.in' })
          .to(el, { scaleY: 1 - 0.05 * k * p.squish, scaleX: 1 + 0.04 * k, duration: 0.07, ease: 'power1.out' })
          .to(el, { scaleY: 1, scaleX: 1, duration: 0.18, ease: 'power1.out' });
      }
      rest(vary(1.1));
      break;
    }
    case 'waddle': {
      const b = vary(0.26) * slow;
      for (const dir of [1, -1]) {
        tl.to(el, { rotation: 4 * k * dir, yPercent: -1.5 * a, duration: b, ease: 'sine.out' }).to(el, { rotation: 0, yPercent: 0, duration: b, ease: 'sine.in' });
      }
      rest(vary(0.9));
      break;
    }
    case 'rock': {
      const b = vary(1.3) * slow;
      tl.to(el, { rotation: 3 * k, duration: b, ease: 'sine.inOut' })
        .to(el, { rotation: -3 * k, duration: b * 2, ease: 'sine.inOut' })
        .to(el, { rotation: 0, duration: b, ease: 'sine.inOut' });
      break;
    }
    case 'lazy': {
      const b = vary(2.2) * slow;
      tl.to(el, { scaleY: 0.975, scaleX: 1.015, duration: b, ease: 'sine.inOut' }).to(el, { scaleY: 1, scaleX: 1, duration: b, ease: 'sine.inOut' });
      break;
    }
    case 'jitter': {
      const b = vary(0.9) * slow;
      tl.to(el, { rotation: 2.5 * k, duration: b, ease: 'sine.inOut' }).to(el, { rotation: 0, duration: b, ease: 'sine.inOut' });
      for (const r of [-3, 3, -2, 0]) tl.to(el, { rotation: r * k, duration: 0.05, ease: 'none' });
      rest(vary(1.4));
      break;
    }
    case 'sleepy': {
      const b = vary(1.8) * slow;
      tl.to(el, { rotation: 4 * k, yPercent: -3 * a, duration: b, ease: 'sine.inOut' })
        .to(el, { rotation: 0, yPercent: 0, duration: b, ease: 'sine.inOut' })
        .to(el, { rotation: -4 * k, yPercent: -3 * a, duration: b, ease: 'sine.inOut' })
        .to(el, { rotation: 0, yPercent: 0, duration: b, ease: 'sine.inOut' });
      break;
    }
    case 'nervous': {
      // Suspense: a fidgety sway, a hopeful little bounce, the odd shiver
      const b = vary(0.3) / (0.8 + p.jitter * 0.4);
      const r = (1.5 + 2 * p.jitter) * k;
      tl.to(el, { rotation: r, duration: b, ease: 'sine.inOut' })
        .to(el, { rotation: -r, duration: b * 2, ease: 'sine.inOut' })
        .to(el, { rotation: 0, duration: b, ease: 'sine.inOut' })
        .to(el, { yPercent: -2.5 * a, duration: 0.14, ease: 'power1.out' })
        .to(el, { yPercent: 0, duration: 0.14, ease: 'power1.in' });
      for (const x of [1, -1, 1, 0]) tl.to(el, { xPercent: x * 1.2 * a * (0.4 + p.jitter), duration: 0.04, ease: 'none' });
      rest(vary(0.5));
      break;
    }
    case 'ponder': {
      tl.to(el, { rotation: 5 * k, duration: 0.5, ease: 'sine.inOut' });
      rest(vary(1.3));
      tl.to(el, { rotation: -4 * k, duration: 0.7, ease: 'sine.inOut' });
      rest(vary(1.1));
      tl.to(el, { rotation: 0, duration: 0.5, ease: 'sine.inOut' });
      break;
    }
  }
  return tl;
}

/** Seconds until the next idle flourish (a hop, a tilt, a twirl), or null for moods without them. */
export function flourishGap(p: Personality, mood: Mood) {
  if (mood === 'lively') return rand(6, 13) / Math.max(0.5, p.energy);
  if (mood === 'happy') return rand(4, 9) / Math.max(0.5, p.energy);
  return null;
}
