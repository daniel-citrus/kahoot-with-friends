import { useEffect, useRef } from 'react';
import { fmt } from '../shared/format.js';
import { prefersReducedMotion } from '../shared/hooks.js';

const FIRST_STAMP_MS = 650; // lets the screen's own entrance finish first
const STAMP_GAP_MS = 550;
const STAMP_MS = 450; // matches --animate-stamp in styles.css
const LANDS_AT = 0.55; // how far into its stamp a bonus hits the page
const COUNT_MS = 450;

const stampDelay = (i) => FIRST_STAMP_MS + i * STAMP_GAP_MS;

// The points for a right answer. The total starts at the speed points; then each bonus stamps
// onto the screen like a sheriff's badge and the total counts up to take it in.
export function PointsTally({ base, bonuses }) {
  const total = useRef();
  const final = base + bonuses.reduce((sum, b) => sum + b.points, 0);
  const counts = bonuses.length > 0 && !prefersReducedMotion();

  // Runs once; a different result arrives as a new message, which remounts this.
  useEffect(() => {
    if (!counts) return;
    const el = total.current;
    // Digits have different widths, so hold the final number's width and count up against the right
    // edge; otherwise the centered total would wobble as it counts
    el.textContent = `+${fmt(final)}`;
    el.style.minWidth = `${el.getBoundingClientRect().width}px`;
    el.textContent = `+${fmt(base)}`;
    const lands = bonuses.map((_, i) => stampDelay(i) + STAMP_MS * LANDS_AT);
    const bumps = lands.map((at) =>
      setTimeout(() => el.animate([{ scale: 1 }, { scale: 1.14 }, { scale: 1 }], { duration: 320, easing: 'ease-out' }), at),
    );
    const start = performance.now();
    let frame;
    const tick = (now) => {
      const t = now - start;
      let value = base;
      bonuses.forEach((b, i) => {
        const k = Math.min(Math.max((t - lands[i]) / COUNT_MS, 0), 1);
        value += b.points * (1 - (1 - k) ** 3);
      });
      el.textContent = `+${fmt(Math.round(value))}`;
      if (t < lands.at(-1) + COUNT_MS) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      bumps.forEach(clearTimeout);
    };
  }, []);

  return (
    <>
      <p className="animate-rise-in text-[clamp(3.4rem,20vw,6rem)] leading-none numerals">
        {/* The counting number is for the eyes; screen readers get the total once */}
        <span ref={total} aria-hidden="true" className="inline-block text-right">
          +{fmt(counts ? base : final)}
        </span>
        <span className="sr-only">{fmt(final)} points</span>
      </p>
      {bonuses.length > 0 && (
        <>
          <p className="animate-rise-in text-lg font-semibold">{fmt(base)} for speed</p>
          <ul className="grid w-full max-w-[21rem] gap-2.5">
            {bonuses.map((b, i) => (
              <li
                key={b.label}
                style={{ animationDelay: `${stampDelay(i)}ms` }}
                className={`flex animate-stamp items-center gap-3 rounded-2xl border-3 border-ink bg-paper py-2 pr-4 pl-2.5 text-left text-ink shadow-drop-sm ${i % 2 ? 'rotate-2' : '-rotate-2'}`}
              >
                <SheriffStar className="w-10 flex-none" />
                <span className="flex-1 leading-tight">
                  <span className="block font-bold">{b.label}</span>
                  {b.detail && <span className="text-[0.95rem]">{b.detail}</span>}
                </span>
                <span className="text-[1.7rem] leading-none numerals">+{fmt(b.points)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

// Six points with a ball on each tip, like a lawman's badge.
const TIPS = [
  [12, 2.5],
  [20.23, 7.25],
  [20.23, 16.75],
  [12, 21.5],
  [3.77, 16.75],
  [3.77, 7.25],
];

function SheriffStar({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <g fill="var(--color-star)" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinejoin="round">
        <path d="M12 2.5 14.5 7.67 20.23 7.25 17 12 20.23 16.75 14.5 16.33 12 21.5 9.5 16.33 3.77 16.75 7 12 3.77 7.25 9.5 7.67Z" />
        {TIPS.map(([x, y]) => (
          <circle key={`${x},${y}`} cx={x} cy={y} r="1.6" />
        ))}
      </g>
      <circle cx="12" cy="12" r="2.4" fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="1.2" />
    </svg>
  );
}
