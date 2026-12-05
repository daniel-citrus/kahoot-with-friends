import { useLayoutEffect, useRef } from 'react';
import { fmt } from '../shared/format.js';
import { prefersReducedMotion } from '../shared/hooks.js';
import { RiseIcon } from '../shared/Marks.jsx';
import { LiveCharacter } from '../anim/index.ts';
import { headline } from './headline.js';
import { PausedPill } from './PausedPill.jsx';
import { transitionsOn } from './transitions.js';

const TITLE = 'font-display text-[clamp(2rem,4.4vw,5.4rem)] leading-none';

// The scoreboard is a race. Each of the top five has a lane, with their character at the end of a
// trail as long as their score (the leader's reaches the end). Once the rows are in (RACE_AT), everyone
// who scored gallops forward by what they earned while the scores count up and the lanes re-sort,
// arriving RACE_MS later (anim/cues.ts times the characters' reactions to that).
const RACE_AT = { rise: 600, slide: 750 }; // ms: after the rows rise in, or after the slide transition
const RACE_MS = 1100;
const RESERVE = '6.5em'; // room past the furthest runner for the rest of it and its score
const span = (share) => `calc(${share} * (100% - ${RESERVE}))`; // a trail's length
const tip = (share) => `calc(0.35em + ${span(share)})`; // where the trail ends and the runner stands
const STRIDE = [{ transform: 'none' }, { transform: 'translateY(-16%) rotate(-5deg)' }, { transform: 'none' }];
const easeInOut = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2);

// Each character's trail takes a color from its look
const TRAIL = {
  'acorn-fox': 'bg-melody',
  'star-bear': 'bg-melody',
  'raincoat-frog': 'bg-star',
  raccoon: 'bg-cactus',
  'diver-penguin': 'bg-denim',
  cinnamon: 'bg-star',
  chick: 'bg-star',
  axolotl: 'bg-melody',
  sprout: 'bg-star',
  pudding: 'bg-star',
  pea: 'bg-cactus',
  marshmallow: 'bg-melody',
  jellyfish: 'bg-denim',
  'tart-cat': 'bg-bow',
  bat: 'bg-melody',
  clover: 'bg-cactus',
};

export function Leaderboard({ state }) {
  const rise = !transitionsOn(); // a slide transition already brings the rows in
  const list = useRef();
  const rows = state.leaderboard;
  const lead = rows[0]?.score ?? 0;
  const share = (score) => (lead ? score / lead : 0);
  const start = rise ? RACE_AT.rise : RACE_AT.slide;
  const left = state.question.total - state.question.index - 1;

  // Rows start where they were before this question, then race to where they are now. After the
  // first question everyone was level (ranked by name), so nobody changes lanes, they just set off.
  useLayoutEffect(() => {
    if (prefersReducedMotion()) return;
    const items = [...list.current.children];
    const pitch = items.length > 1 ? items[1].getBoundingClientRect().top - items[0].getBoundingClientRect().top : 0;
    const timing = { duration: RACE_MS, delay: start, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'backwards' };
    const runs = [];
    items.forEach((item, i) => {
      const p = rows[i];
      const moved = state.question.index === 0 ? 0 : Math.min(p.prevRank || p.rank, items.length + 1) - p.rank;
      if (moved && pitch) {
        if (moved > 0) item.style.zIndex = 1; // climbers pass over the rows they overtake
        const outside = p.prevRank > items.length; // coming up from below the top five
        runs.push(item.animate([{ transform: `translateY(${moved * pitch}px)`, opacity: outside ? 0 : 1 }, { transform: 'none', opacity: 1 }], timing));
      }
      if (!p.gained) return;
      const from = share(p.score - p.gained);
      const to = share(p.score);
      runs.push(item.querySelector('[data-trail]').animate([{ width: span(from) }, { width: span(to) }], timing));
      runs.push(item.querySelector('[data-runner]').animate([{ left: tip(from) }, { left: tip(to) }], timing));
      // A gallop while it runs, kicking up dust, with what it earned floating up overhead
      runs.push(item.querySelector('[data-stride]').animate(STRIDE, { duration: RACE_MS / 4, iterations: 4, delay: start, easing: 'ease-in-out' }));
      runs.push(item.querySelector('[data-dust]').animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: RACE_MS + 150, delay: start, fill: 'both' }));
      runs.push(
        item.querySelector('[data-gain]').animate(
          [
            { opacity: 0, transform: 'translateY(0.4em) scale(0.7)' },
            { opacity: 1, transform: 'none', offset: 0.2 },
            { opacity: 1, transform: 'none', offset: 0.75 },
            { opacity: 0, transform: 'translateY(-0.6em)' },
          ],
          { duration: RACE_MS + 600, delay: start - 100, fill: 'both' },
        ),
      );
    });
    // Scores count up from before the question, alongside the race
    const begin = performance.now() + start;
    let frame;
    const tick = (now) => {
      const k = Math.min(Math.max((now - begin) / RACE_MS, 0), 1);
      items.forEach((item, i) => {
        const { score, gained } = rows[i];
        if (gained > 0) item.querySelector('[data-score]').textContent = fmt(Math.round(score - gained * (1 - easeInOut(k))));
      });
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      runs.forEach((run) => run.cancel());
      cancelAnimationFrame(frame);
    };
  }, []); // once per scoreboard

  return (
    <section className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] justify-items-center gap-[3vh] pt-[1vh]" aria-labelledby="board-title">
      <header className="grid justify-items-center gap-[1.2vh] text-center">
        <p className="relative rounded-full bg-ink px-[0.9em] py-[0.15em] text-[clamp(0.85rem,1.25vw,1.4rem)] font-semibold text-paper">
          {left === 1 ? 'Scoreboard · one question left' : 'Scoreboard'}
          <PausedPill paused={state.paused} className="absolute top-0 left-full ml-[0.6em] text-[1em]" />
        </p>
        <h1 id="board-title" className="font-display text-[clamp(1.8rem,3.8vw,4.6rem)] leading-none text-balance">
          {headline(state)}
        </h1>
      </header>
      <ol ref={list} className="grid w-full max-w-[min(84vw,1500px)] content-center gap-[2.2vh] text-[clamp(1rem,min(2vw,3.6vh),2.4rem)] font-semibold">
        {rows.map((p, i) => {
          // Before the first question everyone was level (ranked by name), so climbing starts after it
          const climbed = p.prevRank && state.question.index > 0 ? p.prevRank - p.rank : 0;
          return (
            <li
              key={p.id}
              style={rise ? { animationDelay: `${i * 70}ms` } : undefined}
              className={`relative grid grid-cols-[1.9em_minmax(0,7.5em)_minmax(0,1fr)] items-center gap-[1vw] ${rise ? 'animate-rise-in' : ''}`}
            >
              <span className={`grid aspect-square place-items-center rounded-full border-3 border-ink shadow-drop-sm numerals ${i === 0 ? 'bg-star' : 'bg-paper'}`}>
                {p.rank}
              </span>
              <span className="grid min-w-0 leading-tight">
                <span className="truncate">{p.name}</span>
                {climbed > 0 && (
                  // Shows once the runners have arrived
                  <span style={{ animationDelay: `${start + RACE_MS}ms` }} className="inline-flex animate-rise-in items-center gap-[0.25em] text-[0.6em] text-leaf numerals">
                    <RiseIcon className="w-[0.8em]" />
                    <span className="sr-only">Up</span> {climbed}
                  </span>
                )}
              </span>
              {/* The lane: a dirt track, the trail run so far, and the runner at its end with its score */}
              <div className={`relative h-[2.3em] rounded-full border-3 ${i === 0 ? 'border-ink/35 bg-star-faded' : 'border-ink/20 bg-paper/75'}`}>
                <span
                  data-trail
                  className={`absolute inset-y-[26%] left-[0.35em] rounded-full border-2 border-ink ${TRAIL[p.character] ?? 'bg-melody'}`}
                  style={{ width: span(share(p.score)) }}
                />
                <span data-runner className="absolute inset-y-0 w-0" style={{ left: tip(share(p.score)) }}>
                  {p.gained > 0 && <Dust />}
                  <span data-stride className="absolute bottom-[14%] left-0 w-[2.5em] origin-bottom -translate-x-1/2">
                    {/* The leader wears the crown once the runners have arrived */}
                    <LiveCharacter id={p.character} actor={p.id} placement="board" crown={p.rank === 1} crownDelay={(start + RACE_MS) / 1000} className="block w-full" />
                  </span>
                  {p.gained > 0 && (
                    <span
                      data-gain
                      className="absolute bottom-[3.2em] left-0 -translate-x-1/2 rounded-full bg-ink px-[0.45em] text-[0.7em] leading-[1.45] whitespace-nowrap text-cactus opacity-0 numerals motion-reduce:opacity-100"
                    >
                      +{fmt(p.gained)}
                      <span className="sr-only"> points, total</span>
                    </span>
                  )}
                  <span data-score className="absolute top-1/2 left-[1.45em] -translate-y-1/2 whitespace-nowrap numerals">
                    {fmt(p.score)}
                  </span>
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// Puffs of dust behind a galloping runner, shown only while it runs
function Dust() {
  return (
    <span data-dust aria-hidden="true" className="absolute right-[0.85em] bottom-[14%] flex opacity-0">
      {[0, 1, 2].map((i) => (
        <span key={i} style={{ animationDelay: `${i * 0.15}s` }} className="size-[0.5em] animate-puff rounded-full border-2 border-ink/25 bg-parchment" />
      ))}
    </span>
  );
}

const STEPS = {
  1: { block: 'h-[36vh] bg-star', delay: 2.4 },
  2: { block: 'h-[25vh] bg-melody', delay: 1.3 },
  3: { block: 'h-[17vh] bg-denim', delay: 0.3 },
};

// Everyone after third place shows once the winner has landed. Up to five fit in a row under the
// podium; a bigger room gets a list beside it.
const REST_AT = 3.2;
const ROW_MAX = 5;

export function Podium({ state }) {
  const [first, second, third] = state.podium;
  const rest = state.podium.slice(3);
  const crowded = rest.length > ROW_MAX;
  return (
    <section
      className={`grid justify-items-center gap-[2vh] ${crowded ? 'grid-cols-[minmax(0,1fr)_minmax(0,30vw)] grid-rows-[auto_minmax(0,1fr)] gap-x-[3vw]' : 'grid-rows-[auto_1fr_auto]'}`}
      aria-labelledby="podium-title"
    >
      <h1 id="podium-title" className={`${TITLE} ${crowded ? 'col-span-2' : ''}`}>
        Final results
      </h1>
      <div className={`grid h-full grid-cols-3 items-end gap-[1.6vw] ${crowded ? 'w-full max-w-[1100px]' : 'w-[min(66vw,1100px)]'}`}>
        <Step player={second} place={2} />
        <Step player={first} place={1} />
        <Step player={third} place={3} />
      </div>
      {crowded ? (
        <Standings players={rest} />
      ) : (
        <ol
          style={{ animationDelay: `${REST_AT}s` }}
          className="flex animate-rise-in flex-wrap justify-center gap-x-[2em] gap-y-[0.5em] text-[clamp(0.95rem,1.5vw,1.6rem)] font-semibold"
        >
          {rest.map((p) => (
            <li key={p.id} className="flex items-center gap-[0.35em]">
              <span className="numerals">{p.rank}</span>
              <LiveCharacter id={p.character} actor={p.id} placement="podium" scale="mini" className="-my-[0.3em] w-[1.6em]" />
              {p.name} <span className="numerals">{fmt(p.score)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// The rest of a big room in order, on a card beside the podium that lines up with the bottom of
// the steps. Its text shrinks when that many rows wouldn't fit the height there is (100cqh): each
// row is 1.9em tall, and the card's tab and padding take another 2.2em.
function Standings({ players }) {
  const fontSize = `min(clamp(0.9rem, 1.45vw, 1.6rem), calc((100cqh - 12px) / ${players.length * 1.9 + 2.2}))`;
  return (
    <div className="grid h-full w-full min-h-0 items-end [container-type:size]">
      <div
        style={{ fontSize, animationDelay: `${REST_AT - 0.1}s` }}
        className="relative animate-rise-in rounded-[18px] border-4 border-ink bg-parchment px-[0.5em] pt-[1em] pb-[0.5em] shadow-drop-lg"
      >
        <p className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink px-[0.9em] py-[0.1em] text-[0.8em] font-semibold whitespace-nowrap text-paper">
          The rest of the posse
        </p>
        <ol className="font-semibold">
          {players.map((p, i) => (
            <li
              key={p.id}
              style={{ animationDelay: `${REST_AT + i * 0.06}s` }}
              className="grid animate-rise-in grid-cols-[1.6em_1.6em_minmax(0,1fr)_auto] items-center gap-[0.5em] border-t-2 border-dashed border-ink/15 px-[0.4em] py-[0.3em] leading-[1.25] first:border-t-0"
            >
              <span className="text-center numerals">{p.rank}</span>
              <LiveCharacter id={p.character} actor={p.id} placement="podium" scale="mini" className="-my-[0.35em] w-full" />
              <span className="truncate">{p.name}</span>
              <span className="text-bow-deep numerals">{fmt(p.score)}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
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
