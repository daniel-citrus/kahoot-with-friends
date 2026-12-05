import { useLayoutEffect, useRef } from 'react';
import { fmt } from '../shared/format.js';
import { prefersReducedMotion } from '../shared/hooks.js';
import { RiseIcon } from '../shared/Marks.jsx';
import { LiveCharacter } from '../anim/index.ts';
import { StepBar } from './StepBar.jsx';
import { transitionsOn } from './transitions.js';

const TITLE = 'font-display text-[clamp(2rem,4.4vw,5.4rem)] leading-none';
const REORDER_MS = 700;

export function Leaderboard({ state }) {
  const rise = !transitionsOn(); // a slide transition already brings the rows in
  const list = useRef();

  // The board first shows the order from before this question, then rows slide into their new
  // places while the scores count up, as the characters hop (anim/cues.ts times them to this).
  // Players coming up from below the top five rise into view. After the first question everyone
  // was level, so there's nothing to reorder.
  useLayoutEffect(() => {
    if (prefersReducedMotion() || state.question?.index === 0) return;
    const rows = [...list.current.children];
    const pitch = rows.length > 1 ? rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top : 0;
    const delay = rise ? 600 : 750; // once the rows are in
    const timing = { duration: REORDER_MS, delay, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'backwards' };
    const moves = rows.map((row, i) => {
      const p = state.leaderboard[i];
      const from = Math.min(p.prevRank || p.rank, rows.length + 1) - p.rank;
      if (!from || !pitch) return null;
      if (from > 0) row.style.zIndex = 1; // climbers pass over the rows they overtake
      const outside = p.prevRank > rows.length;
      return row.animate([{ transform: `translateY(${from * pitch}px)`, opacity: outside ? 0 : 1 }, { transform: 'none', opacity: 1 }], timing);
    });
    // Scores count up from before the question, alongside the slide
    const start = performance.now() + delay;
    let frame;
    const tick = (now) => {
      const k = Math.min(Math.max((now - start) / REORDER_MS, 0), 1);
      const eased = 1 - (1 - k) ** 3;
      rows.forEach((row, i) => {
        const { score, gained } = state.leaderboard[i];
        if (gained > 0) row.querySelector('[data-score]').textContent = fmt(Math.round(score - gained * (1 - eased)));
      });
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      moves.forEach((move) => move?.cancel());
      cancelAnimationFrame(frame);
    };
  }, []); // once per scoreboard

  return (
    <section className="grid content-start justify-items-center gap-[4vh] pt-[2vh]" aria-labelledby="board-title">
      <h1 id="board-title" className={TITLE}>
        Scoreboard
      </h1>
      <ol ref={list} className="grid w-[min(72vw,1200px)] gap-[1.6vh]">
        {state.leaderboard.map((p, i) => {
          // Before the first question everyone was level (ranked by name), so climbing starts after it
          const climbed = p.prevRank && state.question?.index > 0 ? p.prevRank - p.rank : 0;
          return (
            // Rows are stitched like leather tags
            <li
              key={p.id}
              style={rise ? { animationDelay: `${i * 70}ms` } : undefined}
              className={`relative grid ${rise ? 'animate-rise-in' : ''} grid-cols-[1.4em_auto_minmax(0,1fr)_auto_auto] items-center gap-[1vw] rounded-2xl border-3 border-ink px-[1.6vw] py-[1.2vh] text-[clamp(1.1rem,min(2.3vw,4.4vh),2.8rem)] font-semibold shadow-drop outline-2 -outline-offset-8 outline-ink/22 outline-dashed ${i === 0 ? 'bg-star' : 'bg-paper'}`}
            >
              <span className="numerals">{p.rank}</span>
              {/* The leader wears the crown once the rows have settled into place */}
              <LiveCharacter id={p.character} actor={p.id} placement="board" crown={p.rank === 1} crownDelay={rise ? 1.3 : 1.45} className="-my-[0.35em] w-[1.6em]" />
              <span className="truncate">
                {p.name}
                {p.gained > 0 && <span className="ml-[0.6em] text-[0.55em] font-medium opacity-75">+{fmt(p.gained)}</span>}
              </span>
              <span className="inline-flex min-w-[3.5em] items-center justify-end gap-[0.25em] text-[0.6em] text-leaf numerals">
                {climbed > 0 && (
                  <>
                    <RiseIcon className="w-[0.8em]" />
                    <span className="sr-only">Up</span> {climbed}
                  </>
                )}
              </span>
              <span data-score className="min-w-[4ch] text-right numerals">
                {fmt(p.score)}
              </span>
            </li>
          );
        })}
      </ol>
      <StepBar clock={state} />
    </section>
  );
}

const STEPS = {
  1: { block: 'h-[36vh] bg-star', delay: 2.4 },
  2: { block: 'h-[25vh] bg-melody', delay: 1.3 },
  3: { block: 'h-[17vh] bg-denim', delay: 0.3 },
};

export function Podium({ state }) {
  const [first, second, third] = state.podium;
  return (
    <section className="grid grid-rows-[auto_1fr_auto] justify-items-center gap-[2vh]" aria-labelledby="podium-title">
      <h1 id="podium-title" className={TITLE}>
        Final results
      </h1>
      <div className="grid h-full w-[min(66vw,1100px)] grid-cols-3 items-end gap-[1.6vw]">
        <Step player={second} place={2} />
        <Step player={first} place={1} />
        <Step player={third} place={3} />
      </div>
      <ol
        style={{ animationDelay: '3.2s' }}
        className="flex animate-rise-in flex-wrap justify-center gap-x-[2em] gap-y-[0.5em] text-[clamp(0.95rem,1.5vw,1.6rem)] font-semibold"
      >
        {state.podium.slice(3).map((p) => (
          <li key={p.id} className="flex items-center gap-[0.35em]">
            <span className="numerals">{p.rank}</span>
            <LiveCharacter id={p.character} actor={p.id} placement="podium" scale="mini" className="-my-[0.3em] w-[1.6em]" />
            {p.name} <span className="numerals">{fmt(p.score)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Step({ player, place }) {
  const { block, delay } = STEPS[place];
  return (
    <div className="flex min-w-0 flex-col justify-end">
      <div
        style={{ animationDelay: `${delay + 0.45}s` }}
        className={`animate-rise-in pb-[1.4vh] text-center ${player ? '' : 'invisible'}`}
      >
        {/* Each player's character drops onto their step, the winner's biggest and crowned as they land
            (the drop and celebrations are cued in anim/cues.ts, timed to these delays) */}
        {player && (
          <LiveCharacter
            key={player.id} // a fresh character if someone else takes this step
            id={player.character}
            actor={player.id}
            placement="podium"
            scale="hero"
            mood="happy"
            shadow
            crown={place === 1}
            crownDelay={delay + 0.9}
            className={`mx-auto mb-[0.4vh] block ${place === 1 ? 'w-[min(8.5vw,14vh)]' : 'w-[min(6.5vw,11vh)]'}`}
          />
        )}
        <p className="text-[clamp(1.2rem,2.6vw,3.2rem)] leading-[1.05] font-bold wrap-anywhere">{player?.name ?? '–'}</p>
        <p className="text-[clamp(1rem,1.8vw,2rem)] text-bow-deep numerals">{player ? fmt(player.score) : '0'}</p>
      </div>
      <div
        aria-hidden="true"
        style={{ animationDelay: `${delay}s` }}
        className={`grid origin-bottom animate-grow content-start justify-items-center rounded-t-[22px] border-4 border-b-0 border-ink pt-[2vh] font-display text-[clamp(2.4rem,6vw,7rem)] leading-none ${block}`}
      >
        {place}
      </div>
    </div>
  );
}
