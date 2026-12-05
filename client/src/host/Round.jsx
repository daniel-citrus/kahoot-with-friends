import { useRef } from 'react';
import { useFrame } from '../shared/hooks.js';
import { msLeft } from '../shared/socket.js';
import { LETTERS } from '../shared/format.js';
import { OPTION_COLORS } from '../shared/palette.js';
import { dispatch, hostTimeLow } from '../anim/index.ts';
import { joinWords } from '@lib/questions.js';
import { BoltIcon, CheckIcon, FlameIcon } from '../shared/Marks.jsx';
import { prefersReducedMotion } from '../shared/hooks.js';
import { PausedPill } from './PausedPill.jsx';
import { Rail } from './Rail.jsx';
import { play } from './sounds.js';
import { StepBar } from './StepBar.jsx';
import { transitionsOn } from './transitions.js';

// Shown on the tab above the question, so the room knows how to answer before answers open.
const TYPE_LABELS = {
  single: 'Pick one',
  multiple: 'Pick every right answer',
  truefalse: 'True or false',
  text: 'Type the answer',
  number: 'Guess the number',
  order: 'Put in order',
  poll: 'Poll: no wrong answers',
};

// Intro, question and reveal share one layout, with the live player rail on the right.
export function Round({ state }) {
  const { phase, question: q } = state;
  const intro = phase === 'intro';
  const revealed = phase === 'reveal';

  return (
    <section className="grid min-h-0 grid-cols-[minmax(0,1fr)_clamp(220px,20vw,380px)] gap-[2.4vw]">
      <div className={`grid min-h-0 gap-[2.4vh] ${intro ? 'grid-rows-[1fr_auto] items-center' : 'grid-rows-[auto_1fr_auto]'}`}>
        <QuestionSign key={q.index} q={q} intro={intro}>
          <PausedPill paused={state.paused} className="absolute bottom-0 left-[1.6vw] translate-y-1/2" />
          {revealed && <Callouts state={state} />}
        </QuestionSign>
        {intro ? (
          <StepBar clock={state} />
        ) : (
          <>
            {/* Sized by the space the question and answers leave, so long answers shrink the timer instead of covering it */}
            <div className="grid min-h-0 place-items-center [container-type:size]">
              {revealed ? (
                state.counts?.length > 0 ? <Chart q={q} counts={state.counts} /> : <Tally players={state.players} />
              ) : (
                <Timer clock={state} />
              )}
            </div>
            <Options q={q} revealed={revealed} />
          </>
        )}
      </div>
      <Rail state={state} />
    </section>
  );
}

// The question hangs on a cream sign, with its type on a tab at the top. When the answers open it
// glides from the middle of the screen up above them (question-sign in styles.css).
function QuestionSign({ q, intro, children }) {
  return (
    <header
      className={`question-sign relative mt-[1.4vh] w-full rounded-[22px] border-4 border-ink bg-paper px-[2.4vw] pt-[2.6vh] pb-[2.2vh] shadow-[0_8px_0_var(--color-ink)] ${intro && !transitionsOn() ? 'animate-intro-in' : ''}`}
    >
      <p className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-[55%] rounded-full bg-ink px-[0.9em] py-[0.15em] text-[clamp(0.85rem,1.25vw,1.4rem)] font-semibold whitespace-nowrap text-paper">
        {TYPE_LABELS[q.type]}
      </p>
      <h1
        className={`text-center leading-[1.08] font-semibold text-balance ${intro ? 'text-[clamp(2rem,4.6vw,5.8rem)]' : 'text-[clamp(1.6rem,min(3.2vw,5.2vh),4rem)]'}`}
      >
        {q.text}
      </h1>
      {children}
    </header>
  );
}

const CALLOUT_AT = 1.8; // seconds into the reveal, once the points have merged into the scores (Rail.jsx)

// The reveal's second beat: one or two callouts stamped onto the sign's corner. Who was fastest and
// any streak of three or more, everyone getting it, nobody getting it, or a poll's winner.
function Callouts({ state }) {
  const q = state.question;
  const results = state.players.filter((p) => p.result);
  const right = results.filter((p) => p.result.correct);
  const items = [];
  if (q.type === 'poll') {
    if (q.pollTop) items.push({ key: 'poll', look: 'bg-paper', text: `Most votes: ${q.pollTop}` });
  } else if (right.length === 0) {
    items.push({ key: 'none', look: 'bg-paper', text: 'Tough one! Nobody got it' });
  } else {
    if (right.length === results.length && results.length > 1) items.push({ key: 'all', look: 'bg-cactus', text: 'Everyone got it!' });
    const fastest = right.filter((p) => p.result.fastest);
    if (fastest.length) items.push({ key: 'fast', look: 'bg-star', icon: <BoltIcon className="w-[1em] flex-none" />, text: `Fastest: ${joinWords(fastest.map((p) => p.name))}` });
    const hot = right.filter((p) => p.streak >= 3).sort((a, b) => b.streak - a.streak)[0];
    if (hot) items.push({ key: 'streak', look: 'bg-melody', icon: <FlameIcon className="w-[0.9em] flex-none" />, text: `${hot.name}: ${hot.streak} in a row` });
  }
  return (
    <ul className="absolute right-[1.6vw] bottom-0 flex max-w-[70%] translate-y-1/2 justify-end gap-[0.6vw] text-[clamp(0.85rem,1.25vw,1.4rem)]">
      {items.slice(0, 2).map((item, i) => (
        <li
          key={item.key}
          style={{ animationDelay: `${CALLOUT_AT + i * 0.15}s` }}
          className={`flex min-w-0 animate-stamp items-center gap-[0.35em] rounded-full border-3 border-ink px-[0.8em] py-[0.15em] font-semibold whitespace-nowrap shadow-drop-sm ${item.look}`}
        >
          {item.icon}
          <span className="truncate">{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

function Timer({ clock }) {
  const ring = useRef();
  const number = useRef();
  const lowest = useRef(null); // the lowest second shown so far
  useFrame(() => {
    const left = msLeft(clock);
    const seconds = Math.ceil(left / 1000);
    // Ticks through the last five seconds. Only on a new low, since each update from the server can
    // nudge the clock back a hair, and not on the first frame, so a reload doesn't tick.
    if (lowest.current !== null && seconds < lowest.current && seconds > 0 && seconds <= 5) {
      play('tick');
      dispatch(hostTimeLow(clock, seconds)); // players still thinking get more and more nervous
      if (!prefersReducedMotion()) number.current.animate([{ scale: 1.1 }, { scale: 1 }], { duration: 160, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
    lowest.current = Math.min(lowest.current ?? seconds, seconds);
    number.current.textContent = seconds;
    ring.current.style.setProperty('--p', left / clock.durationMs);
    ring.current.dataset.urgent = seconds <= 5;
  });
  return (
    // Faded while the game is paused, since its clock has stopped
    <div className={`transition-opacity duration-200 ${clock.paused ? 'opacity-45' : ''}`}>
      <div
        ref={ring}
        className="@container grid aspect-square w-[min(clamp(110px,11vw,220px),calc(100cqh-8px))] animate-pop-in place-items-center rounded-full border-4 border-ink shadow-[0_7px_0_var(--color-ink)] timer-ring data-[urgent=true]:[--ring:var(--color-bow)]"
      >
        <span
          ref={number}
          className="grid aspect-square w-[72%] place-items-center rounded-full border-4 border-ink bg-paper pt-[0.04em] text-[34cqw] leading-none numerals"
        />
      </div>
    </div>
  );
}

// How many players picked each answer, as bars labeled with the answers' letters.
function Chart({ q, counts }) {
  const isPoll = q.type === 'poll';
  const bars = counts.map((count, i) => {
    const faded = !isPoll && !q.correct.includes(i);
    return {
      count,
      name: `${LETTERS[i]}, ${q.options[i]}`,
      look: faded ? `${OPTION_COLORS[i].faded} border-ink/40` : `${OPTION_COLORS[i].fill} border-ink`,
      label: (
        <span className={`grid aspect-square w-[2.1em] place-items-center rounded-full font-display leading-none text-paper ${faded ? 'bg-ink/30' : 'bg-ink'}`}>
          {LETTERS[i]}
        </span>
      ),
    };
  });
  return (
    <Bars
      caption={isPoll ? 'Votes for each answer' : 'How many picked each answer'}
      empty={isPoll ? 'No votes this time' : 'Nobody answered in time'}
      bars={bars}
    />
  );
}

// Typed answers, numbers and orders have no options to count, so the room's results fill the space
// instead: how many got it right, missed it, or ran out of time.
function Tally({ players }) {
  const results = players.map((p) => p.result).filter(Boolean);
  const right = results.filter((r) => r.correct).length;
  const unanswered = results.filter((r) => !r.answered).length;
  const quiet = 'border-ink/30 bg-paper text-ink/75';
  const groups = [
    { name: 'Right', count: right, look: 'bg-cactus border-ink', tag: 'border-ink bg-ink text-paper' },
    { name: 'Wrong', count: results.length - right - unanswered, look: 'bg-bow-faded border-ink/40', tag: quiet },
  ];
  if (unanswered) groups.push({ name: 'No answer', count: unanswered, look: 'bg-paper border-ink/40', tag: quiet });
  const bars = groups.map(({ name, count, look, tag }) => ({
    count,
    name,
    look,
    label: <span className={`block rounded-full border-2 px-[0.7em] py-[0.15em] leading-none font-semibold whitespace-nowrap ${tag}`}>{name}</span>,
  }));
  return <Bars caption="How the room did" empty="Nobody answered in time" bars={bars} />;
}

// Bars sized by their counts, each with its count above and its label below. `bars` lists
// { count, name (for screen readers), look (the bar's colors), label }.
function Bars({ caption, empty, bars }) {
  const max = Math.max(...bars.map((b) => b.count));
  if (max === 0) {
    return (
      <p className="rounded-full border-3 border-ink bg-paper px-[1.2em] py-[0.4em] text-[min(clamp(1.1rem,2vw,2.2rem),30cqh)] font-semibold shadow-drop-sm">
        {empty}
      </p>
    );
  }
  return (
    // Everything inside scales down with the space left (cqh), so the chart always fits above the answers
    <figure className="m-0 grid h-full max-h-[36vh] min-h-0 grid-rows-[auto_minmax(0,1fr)] justify-items-center gap-[min(1.2vh,3cqh)]">
      <figcaption className="text-[min(clamp(0.95rem,1.4vw,1.5rem),10cqh)] font-semibold">{caption}</figcaption>
      <ul className="flex h-full min-h-0 items-end gap-[1.6vw]">
        {bars.map(({ count, name, look, label }) => (
          <li key={name} className="grid h-full w-[clamp(48px,7vw,140px)] grid-rows-[auto_minmax(0,1fr)_auto] justify-items-center gap-[min(0.8vh,2cqh)]">
            <span className="text-[min(clamp(1.3rem,2.4vw,2.8rem),17cqh)] leading-none numerals">
              <span className="sr-only">{name}: </span>
              {count}
            </span>
            <span className="flex w-full items-end">
              {count > 0 && (
                <span
                  className={`h-full w-full origin-bottom animate-grow rounded-t-xl rounded-b-sm border-3 ${look}`}
                  style={{ transform: `scaleY(${count / max})` }}
                />
              )}
            </span>
            <span aria-hidden="true" className="text-[min(clamp(0.9rem,1.4vw,1.6rem),9cqh)]">
              {label}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

const PROMPTS = {
  text: 'Type your answer on your phone',
  number: 'Enter your guess on your phone',
};

function Options({ q, revealed }) {
  const correct = q.correct ?? [];
  // Full-sentence answers get a size smaller, so four of them still leave room for the timer. Sizes
  // follow the screen's width but stop at what its height allows, for wide, short windows.
  const long = q.options?.some((text) => text.length > 60);
  let tiles;
  if (PROMPTS[q.type]) {
    // Typed answers have no options: one wide card asks for the answer, then shows it.
    tiles = revealed ? (
      <Tile prompt mark={<CheckIcon className="w-[0.8em]" />} text={q.answerText} state="right" note={q.alsoAccepted.length ? `Also accepted: ${q.alsoAccepted.join(', ')}` : null} />
    ) : (
      <Tile prompt mark="?" text={PROMPTS[q.type]} />
    );
  } else if (q.type === 'order' && revealed) {
    // Lay the options out in the right sequence, numbered, keeping each one's color.
    tiles = correct.map((option, place) => <Tile key={option} order={place} index={option} mark={place + 1} text={q.options[option]} state="placed" />);
  } else {
    tiles = q.options.map((text, i) => {
      let state = null;
      if (revealed && q.type !== 'poll') state = correct.includes(i) ? 'right' : 'wrong';
      return <Tile key={i} order={i} index={i} mark={LETTERS[i]} text={text} state={state} />;
    });
  }
  return (
    <ol className={`grid grid-cols-2 gap-x-[1.4vw] gap-y-[1.6vh] ${long ? 'text-[clamp(1rem,min(1.75vw,2.9vh),2.3rem)]' : 'text-[clamp(1.1rem,min(2.1vw,3.4vh),2.7rem)]'}`}>
      {tiles}
    </ol>
  );
}

// Tiles rise in one after another (`order`) as the answers open; the right one pops on the reveal.
function Tile({ index = 0, order = 0, mark, text, state = null, prompt = false, note = null }) {
  let look = `border-ink shadow-drop ${OPTION_COLORS[index].tile}`;
  if (prompt) look = `border-ink shadow-drop text-ink ${state === 'right' ? 'bg-cactus' : 'bg-paper'}`;
  else if (state === 'wrong') look = 'border-ink/30 bg-paper/60 text-ink/50 shadow-[0_6px_0_rgb(59_30_28/0.25)]';

  return (
    <li
      style={{ animationDelay: state === 'right' ? undefined : `${order * 60}ms` }}
      className={`flex min-h-[11vh] items-center gap-[0.6em] rounded-[18px] border-3 py-[0.5em] pr-[0.9em] pl-[0.5em] leading-[1.1] font-semibold transition-colors duration-300 ${look} ${prompt ? 'col-span-2 justify-center' : ''} ${state === 'right' ? 'animate-right-pop' : 'animate-rise-in'}`}
    >
      <span
        aria-hidden="true"
        className={`grid aspect-square w-[1.9em] flex-none place-items-center rounded-full font-display leading-none text-paper ${state === 'wrong' ? 'bg-ink/30' : 'bg-ink'}`}
      >
        {mark}
      </span>
      <span className={prompt ? '' : 'flex-1'}>
        {!prompt && <span className="sr-only">{mark}: </span>}
        {text}
        {note && <span className="mt-[0.3em] block text-[0.5em] font-medium">{note}</span>}
      </span>
      {state === 'right' && !prompt && (
        <>
          <CheckIcon className="w-[1.25em] flex-none" />
          <span className="sr-only">, the right answer</span>
        </>
      )}
    </li>
  );
}
