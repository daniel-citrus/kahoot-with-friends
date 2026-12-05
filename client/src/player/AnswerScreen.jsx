import { useRef, useState } from 'react';
import { MAX_TYPED_LENGTH, parseNumber } from '@lib/questions.js';
import { useFrame } from '../shared/hooks.js';
import { msLeft } from '../shared/socket.js';
import { LETTERS } from '../shared/format.js';
import { BUTTON, INPUT, OPTION_COLORS } from '../shared/palette.js';
import { dispatch, play, playerTimeLow } from '../anim/index.ts';
import { CheckIcon } from '../shared/Marks.jsx';

const HINTS = {
  single: 'Pick one',
  multiple: 'Pick every right answer',
  truefalse: 'True or false?',
  text: 'Type your answer',
  number: 'Enter a number',
  order: 'Tap them in order, first to last',
  poll: 'Vote for one',
};

const SUBMIT = `${BUTTON} mt-2 px-4 py-[0.7em] text-[1.3rem] short:mt-0 short:py-[0.45em] short:text-[1.15rem]`;

// Options two to a row on a phone held upright, all in one row on a phone turned sideways
const OPTION_COLUMNS = { 2: 'grid-cols-1 short:grid-cols-2', 3: 'grid-cols-2 short:grid-cols-3', 4: 'grid-cols-2 short:grid-cols-4' };

// `actor` is the player's id, for their character in the header: it nods at each pick and gets
// nervous as time runs out.
export function AnswerScreen({ q, clock, actor, onAnswer }) {
  return (
    <main className="flex flex-1 flex-col gap-3.5 px-4 pt-3 pb-6 short:gap-2 short:pt-2 short:pb-3">
      <Countdown label={`Question ${q.index + 1} of ${q.total}`} clock={clock} actor={actor} />
      <p className="text-center text-lg font-semibold">{HINTS[q.type]}</p>
      {q.type === 'text' || q.type === 'number' ? (
        <TypedAnswer number={q.type === 'number'} onAnswer={onAnswer} />
      ) : (
        <OptionAnswer q={q} actor={actor} onAnswer={onAnswer} />
      )}
    </main>
  );
}

function Countdown({ label, clock, actor }) {
  const seconds = useRef();
  const bar = useRef();
  const lowest = useRef(null); // the lowest second shown so far
  useFrame(() => {
    const left = msLeft(clock);
    const s = Math.ceil(left / 1000);
    // Only on a new low, and not on the first frame, so a reload doesn't set the character off
    if (lowest.current !== null && s < lowest.current) dispatch(playerTimeLow({ id: actor }, s));
    lowest.current = Math.min(lowest.current ?? s, s);
    seconds.current.textContent = s;
    bar.current.style.transform = `scaleX(${left / clock.durationMs})`;
    bar.current.dataset.urgent = s <= 5;
  });
  return (
    <>
      <div className="flex items-center justify-between font-semibold">
        <span>{label}</span>
        <span ref={seconds} aria-hidden="true" className="numerals" />
      </div>
      <div className="h-2.5 overflow-hidden rounded-full border-2 border-ink bg-paper">
        <span ref={bar} className="block h-full origin-left bg-star data-[urgent=true]:bg-bow" />
      </div>
    </>
  );
}

// Single choice, true/false and polls answer on the first tap. Multiple choice toggles
// picks; "put in order" numbers the options as they're tapped (tap again to take one back).
function OptionAnswer({ q, actor, onAnswer }) {
  const [picks, setPicks] = useState([]);
  const many = q.type === 'multiple' || q.type === 'order';
  const count = q.options.length;

  const tap = (i) => {
    if (!many) return onAnswer(i);
    navigator.vibrate?.(10);
    play(actor, 'header', 'answerPick');
    setPicks((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  };

  let submit = null;
  if (q.type === 'multiple') {
    submit = { ready: picks.length > 0, label: picks.length ? 'Submit answers' : 'Pick at least one', value: [...picks].sort((a, b) => a - b) };
  } else if (q.type === 'order') {
    const left = count - picks.length;
    submit = { ready: left === 0, label: left ? `Tap ${left} more` : 'Submit order', value: picks };
  }

  return (
    <>
      <div className={`grid flex-1 auto-rows-fr gap-3.5 pb-1.5 short:gap-2.5 ${OPTION_COLUMNS[count]}`}>
        {q.options.map((text, i) => {
          const place = picks.indexOf(i);
          const picked = place !== -1;
          let mark = LETTERS[i];
          if (picked) mark = q.type === 'order' ? place + 1 : <CheckIcon className="w-[0.85em]" />;
          return (
            <button
              key={i}
              type="button"
              aria-pressed={many ? picked : undefined}
              aria-label={`${LETTERS[i]}: ${text}${picked && q.type === 'order' ? `, placed ${place + 1}` : ''}`}
              onClick={() => tap(i)}
              className={`group flex touch-manipulation flex-col items-center justify-center gap-3 rounded-[18px] border-3 border-ink px-2.5 py-3.5 text-center short:gap-1.5 short:py-2 text-[1.15rem] leading-[1.1] font-semibold wrap-anywhere shadow-drop transition-[translate,box-shadow] duration-75 select-none active:translate-y-1 active:shadow-pressed aria-pressed:translate-y-1 aria-pressed:shadow-[0_2px_0_var(--color-ink),inset_0_0_0_5px_var(--color-paper)] ${OPTION_COLORS[i].tile}`}
            >
              <span
                aria-hidden="true"
                className="grid aspect-square w-[2.4em] place-items-center rounded-full bg-ink font-display text-[1.4rem] leading-none text-paper short:w-[2em] short:text-[1.2rem] group-aria-pressed:border-3 group-aria-pressed:border-ink group-aria-pressed:bg-paper group-aria-pressed:text-ink"
              >
                {mark}
              </span>
              <span>{text}</span>
            </button>
          );
        })}
      </div>
      {submit && (
        <button type="button" disabled={!submit.ready} onClick={() => onAnswer(submit.value)} className={SUBMIT}>
          {submit.label}
        </button>
      )}
    </>
  );
}

function TypedAnswer({ number, onAnswer }) {
  const [value, setValue] = useState('');
  const [negative, setNegative] = useState(false);
  const [error, setError] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (number) {
      const n = parseNumber(value);
      if (n == null) return setError('Enter a number, like 1969 or 3.5.');
      return onAnswer(negative ? -n : n);
    }
    if (!value.trim()) return setError('Type an answer first.');
    onAnswer(value.trim());
  };

  return (
    <form onSubmit={submit} noValidate className="grid flex-1 content-center gap-3">
      <label htmlFor="answer" className="sr-only">
        {number ? 'Your number' : 'Your answer'}
      </label>
      <div className="flex gap-2.5">
        {number && (
          // Phone number pads often have no minus key
          <button
            type="button"
            aria-pressed={negative}
            aria-label="Negative number"
            onClick={() => setNegative((n) => !n)}
            className="w-13 flex-none rounded-[14px] border-3 border-ink bg-paper text-[1.6rem] font-bold aria-pressed:bg-ink aria-pressed:text-paper"
          >
            −
          </button>
        )}
        <input
          id="answer"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError('');
          }}
          inputMode={number ? 'decimal' : 'text'}
          maxLength={number ? 20 : MAX_TYPED_LENGTH}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          autoFocus
          className={INPUT}
        />
      </div>
      <button type="submit" className={SUBMIT}>
        Submit
      </button>
      <p role="alert" className="min-h-[1.4em] font-semibold text-bow-deep">
        {error}
      </p>
    </form>
  );
}
