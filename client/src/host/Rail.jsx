import { useLayoutEffect, useRef } from 'react';
import { fmt, plural } from '../shared/format.js';
import { prefersReducedMotion } from '../shared/hooks.js';
import { LiveCharacter } from '../anim/index.ts';
import { CheckIcon, CrossIcon } from '../shared/Marks.jsx';

const ROW_LOOK = {
  idle: 'border-transparent bg-white/10',
  waiting: 'border-transparent bg-white/10 text-paper/70',
  answered: 'border-ink bg-paper text-ink',
  right: 'border-ink bg-cactus text-ink',
  wrong: 'border-transparent bg-white/10 text-paper/75',
};

// Right and wrong get a mark on the character's corner once the answer shows. While the question is
// open the row itself says who's locked in (it turns cream), with no mark.
const MARK_LOOK = {
  right: 'border-ink bg-ink text-cactus',
  wrong: 'border-ink bg-bow text-paper',
};

const ROW_SIZE = {
  roomy: 'px-[0.6em] py-[0.55em]',
  normal: 'px-[0.6em] py-[0.4em]',
  dense: 'px-[0.5em] py-[0.15em] leading-[1.2]',
};
// Each size's text, and how tall a row is in ems (line height plus padding) and the gap between rows
const ROW_FIT = {
  roomy: { text: 'clamp(0.9rem, 1.3vw, 1.45rem)', ems: 2.6, gap: '0.8vh' },
  normal: { text: 'clamp(0.9rem, 1.3vw, 1.45rem)', ems: 2.3, gap: '0.8vh' },
  // Tight padding, so a full room's names stay readable on a short screen
  dense: { text: 'clamp(0.7rem, 1.15vw, 1.2rem)', ems: 1.5, gap: '0.4vh' },
};

// The rows' text size: their size's usual text, made smaller when that many rows wouldn't fit the
// height the list has (100cqh), so every player shows on any window
function rowText(size, count) {
  const { text, ems, gap } = ROW_FIT[size];
  return `min(${text}, calc((100cqh - 12px - ${count} * (4px + ${gap})) / ${count * ems}))`;
}
const CHARACTER_SIZE = {
  roomy: '-my-[0.5em] w-[2.4em]',
  normal: '-my-[0.3em] w-[1.8em]',
  dense: '-my-[0.2em] w-[1.55em]',
};
// On small characters the mark is smaller too, so it doesn't hide them
const MARK_SIZE = { roomy: 'text-[0.6em]', normal: 'text-[0.6em]', dense: 'text-[0.5em]' };

// On the reveal, rows first light up with who got it right. Then, at MERGE_AT, each right answer's
// points slide into its player's score as it counts up, and the rows move to their new places.
const MERGE_AT = 1200;
const SLIDE_MS = 550;

// While a question is open, characters ponder until their player locks in, then fidget in suspense.
const QUESTION_MOODS = { waiting: 'thinking', answered: 'waiting' };

function moodOf(p, phase, status) {
  if (!p.connected) return 'still';
  return phase === 'question' ? QUESTION_MOODS[status] : 'calm';
}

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
  const lastPhase = useRef(phase);
  // Rows shrink as players join: roomy with big characters for a small group, tight past 12
  const size = players.length > 12 ? 'dense' : players.length > 8 ? 'normal' : 'roomy';

  // Slide rows from where they were to their new rank, and pop a row when its player answers.
  // Measured by layout (offsetTop), so an update mid-slide doesn't start it over.
  useLayoutEffect(() => {
    const animate = !prefersReducedMotion();
    const delay = phase === 'reveal' && lastPhase.current === 'question' ? MERGE_AT : 0; // rows hold until the points add on
    const tops = new Map();
    for (const p of players) {
      const row = rows.current.get(p.id);
      if (!row) continue;
      const top = row.offsetTop;
      tops.set(p.id, top);
      if (!animate) continue;
      const before = lastTops.current.get(p.id);
      if (before != null && Math.abs(before - top) > 1) {
        row.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], {
          duration: SLIDE_MS,
          delay,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
          fill: 'backwards',
        });
      }
      const status = statusOf(p, phase);
      if (status === 'answered' && lastStatus.current.get(p.id) === 'waiting') {
        row.animate([{ scale: 1 }, { scale: 1.06 }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
      }
    }
    lastTops.current = tops;
    lastStatus.current = new Map(players.map((p) => [p.id, statusOf(p, phase)]));
    lastPhase.current = phase;
  });

  return (
    <aside
      aria-labelledby="rail-title"
      className="flex min-h-0 flex-col gap-[1.4vh] rounded-[20px] border-3 border-ink bg-denim-deep px-[max(1vw,18px)] py-[2.2vh] text-paper outline-2 -outline-offset-9 outline-paper/45 outline-dashed"
    >
      <h2 id="rail-title" aria-live="polite" className="text-[clamp(0.95rem,1.35vw,1.5rem)] font-semibold tabular-nums">
        {railTitle(state)}
      </h2>
      {/* Fills the rest of the pocket, and the rows size themselves to fit it. Padded up into the gap
          above, so the top row's characters can hop without being clipped */}
      <div className="-mt-[0.6em] min-h-0 flex-1 [container-type:size]">
        <ol className="grid h-full content-start overflow-hidden pt-[0.6em]" style={{ fontSize: rowText(size, players.length), gap: ROW_FIT[size].gap }}>
          {players.map((p, i) => {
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
                className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-[0.55em] rounded-xl border-2 font-semibold transition-colors duration-250 ${ROW_LOOK[status]} ${p.connected ? '' : 'opacity-45'} ${ROW_SIZE[size]}`}
              >
                {/* The character spills into the row's padding so rows stay as short as the text; the
                    right or wrong mark sits on its corner */}
                <span className={`relative ${CHARACTER_SIZE[size]}`}>
                  <LiveCharacter id={p.character} actor={p.id} placement="rail" scale="mini" mood={moodOf(p, phase, status)} className="block w-full" />
                  {MARK_LOOK[status] && (
                    <span
                      role="img"
                      aria-label={label}
                      style={{ animationDelay: `${Math.min(i * 25, 300)}ms` }}
                      className={`absolute -right-[0.35em] -bottom-[0.15em] grid aspect-square w-[1.6em] animate-badge-in place-items-center rounded-full border-2 leading-none ${MARK_SIZE[size]} ${MARK_LOOK[status]}`}
                    >
                      {status === 'right' ? <CheckIcon className="w-[78%]" /> : <CrossIcon className="w-[72%]" />}
                    </span>
                  )}
                </span>
                <span className="truncate">
                  {p.name}
                  {label && !MARK_LOOK[status] && <span className="sr-only">, {label.toLowerCase()}</span>}
                </span>
                <Score score={p.score} gained={status === 'right' ? p.result.points : 0} />
              </li>
            );
          })}
        </ol>
      </div>
    </aside>
  );
}

// A row's score, which the rows are ranked by. On the reveal a right answer's points pop up beside
// it, then slide in as it counts up to the new total, so the two read as one change. Written
// straight to the DOM, like the timer, so an update mid-count doesn't reset it.
function Score({ score, gained }) {
  const total = useRef();
  const chip = useRef();
  useLayoutEffect(() => {
    const el = total.current;
    el.textContent = fmt(score);
    if (!gained || prefersReducedMotion()) return;
    const from = score - gained;
    el.textContent = fmt(from);
    const pop = chip.current.animate([{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], {
      duration: 300,
      delay: 200,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      fill: 'both',
    });
    const merge = chip.current.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(75%) scale(0.7)' }], {
      duration: 300,
      delay: MERGE_AT,
      easing: 'ease-in',
      fill: 'forwards',
    });
    const start = performance.now() + MERGE_AT;
    let frame;
    const tick = (now) => {
      const k = Math.min(Math.max((now - start) / SLIDE_MS, 0), 1);
      el.textContent = fmt(Math.round(from + gained * (1 - (1 - k) ** 3)));
      if (k < 1) frame = requestAnimationFrame(tick);
      else el.animate([{ scale: 1 }, { scale: 1.2 }, { scale: 1 }], { duration: 300, easing: 'ease-out' });
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      pop.cancel();
      merge.cancel();
    };
  }, [score, gained]);

  return (
    <span className="relative numerals">
      {gained > 0 && (
        <span ref={chip} className="absolute inset-y-0 right-full mr-[0.35em] flex items-center opacity-0">
          <span className="rounded-full bg-ink px-[0.45em] text-[0.8em] leading-[1.45] whitespace-nowrap text-cactus">
            +{fmt(gained)}
            <span className="sr-only"> points, total </span>
          </span>
        </span>
      )}
      <span ref={total} className="inline-block" />
    </span>
  );
}
