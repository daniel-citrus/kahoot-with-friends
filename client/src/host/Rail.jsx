import { useLayoutEffect, useRef } from 'react';
import { fmt, plural } from '../shared/format.js';
import { prefersReducedMotion } from '../shared/hooks.js';

const ROW_LOOK = {
  idle: 'border-transparent bg-white/10',
  waiting: 'border-transparent bg-white/10 text-paper/70',
  answered: 'border-ink bg-paper text-ink',
  right: 'border-ink bg-cactus text-ink',
  wrong: 'border-transparent bg-white/10 text-paper/75',
};

const DOT_LOOK = {
  idle: 'border-paper/40',
  waiting: 'border-dashed border-paper/40',
  answered: 'border-ink bg-star',
  right: 'border-ink bg-ink text-cactus',
  wrong: 'border-ink bg-bow text-paper',
};

function statusOf(p, phase) {
  if (phase === 'question') return p.answered ? 'answered' : 'waiting';
  if (phase === 'reveal' && p.result) {
    if (p.result.poll) return p.result.answered ? 'answered' : 'idle';
    return p.result.correct ? 'right' : 'wrong';
  }
  return 'idle';
}

function railTitle(state) {
  const { phase, players } = state;
  const results = players.filter((p) => p.result);
  if (phase === 'question') return `${state.answeredCount} of ${state.activeCount} answered`;
  if (phase === 'reveal' && state.question.type === 'poll') {
    return `${results.filter((p) => p.result.answered).length} of ${results.length} voted`;
  }
  if (phase === 'reveal') return `${results.filter((p) => p.result.correct).length} of ${results.length} got it right`;
  return plural(players.filter((p) => p.connected).length, 'player');
}

// Live player list beside the question: a denim pocket with cream stitching. Rows light up as
// people lock in (never showing what they picked), then show who got it right in rank order.
export function Rail({ state }) {
  const { phase, players } = state;
  const isPoll = state.question?.type === 'poll';
  const rows = useRef(new Map()); // player id → row element
  const lastTops = useRef(new Map());
  const lastStatus = useRef(new Map());
  const dense = players.length > 12;

  // Slide rows from where they were to their new rank, and pop a row when its player answers.
  useLayoutEffect(() => {
    const animate = !prefersReducedMotion();
    const tops = new Map();
    for (const p of players) {
      const row = rows.current.get(p.id);
      if (!row) continue;
      const top = row.getBoundingClientRect().top;
      tops.set(p.id, top);
      if (!animate) continue;
      const before = lastTops.current.get(p.id);
      if (before != null && Math.abs(before - top) > 1) {
        row.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], {
          duration: 550,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
        });
      }
      const status = statusOf(p, phase);
      if (status === 'answered' && lastStatus.current.get(p.id) === 'waiting') {
        row.animate([{ scale: 1 }, { scale: 1.06 }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
      }
    }
    lastTops.current = tops;
    lastStatus.current = new Map(players.map((p) => [p.id, statusOf(p, phase)]));
  });

  return (
    <aside
      aria-labelledby="rail-title"
      className="flex min-h-0 flex-col gap-[1.4vh] rounded-[20px] border-3 border-ink bg-denim-deep px-[max(1vw,18px)] py-[2.2vh] text-paper outline-2 -outline-offset-9 outline-paper/45 outline-dashed"
    >
      <h2 id="rail-title" aria-live="polite" className="text-[clamp(0.95rem,1.35vw,1.5rem)] font-semibold tabular-nums">
        {railTitle(state)}
      </h2>
      <ol className="grid min-h-0 content-start gap-[0.8vh] overflow-hidden">
        {players.map((p) => {
          const status = statusOf(p, phase);
          const label = {
            answered: isPoll && phase === 'reveal' ? 'Voted' : 'Answered',
            waiting: 'Thinking',
            right: 'Correct',
            wrong: p.result?.answered ? 'Wrong' : 'No answer',
          }[status];
          return (
            <li
              key={p.id}
              ref={(el) => (el ? rows.current.set(p.id, el) : rows.current.delete(p.id))}
              className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-[0.55em] rounded-xl border-2 font-semibold transition-colors duration-250 ${ROW_LOOK[status]} ${p.connected ? '' : 'opacity-45'} ${dense ? 'px-[0.5em] py-[0.2em] text-[clamp(0.8rem,1.05vw,1.15rem)]' : 'px-[0.6em] py-[0.4em] text-[clamp(0.9rem,1.3vw,1.45rem)]'}`}
            >
              <span
                role={label ? 'img' : undefined}
                aria-label={label}
                className={`grid aspect-square w-[1.4em] place-items-center rounded-full border-2 text-[0.8em] leading-none transition-colors duration-250 ${DOT_LOOK[status]}`}
              >
                {{ right: '✓', wrong: '✕' }[status] ?? ''}
              </span>
              <span className="truncate">{p.name}</span>
              <span className="font-bold tabular-nums">{status === 'right' ? `+${fmt(p.result.points)}` : fmt(p.score)}</span>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
