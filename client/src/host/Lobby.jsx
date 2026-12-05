import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { socket } from '../shared/socket.js';
import { plural } from '../shared/format.js';
import { getSettings, LiveCharacter, subscribeSettings } from '../anim/index.ts';
import { CrossIcon } from '../shared/Marks.jsx';

// Character cards start big and shrink as the room fills up, so everyone fits without scrolling.
// Up to 12 can wrap onto two rows, so they also stop at what two rows of the pen allow (cqh).
function cardSize(count) {
  if (count <= 6) return 'text-[clamp(1rem,1.6vw,1.8rem)] [--card:min(9vw,16vh,36cqh)]';
  if (count <= 12) return 'text-[clamp(0.95rem,1.45vw,1.6rem)] [--card:min(7vw,12vh,36cqh)]';
  return 'text-[clamp(0.85rem,1.2vw,1.35rem)] [--card:min(5.2vw,9vh)]';
}

export function Lobby({ state, setup }) {
  const players = state.players;

  return (
    <section className="grid min-h-0 grid-cols-[auto_1fr] items-start gap-[4vw] pt-[1vh]" aria-labelledby="join-title">
      <WantedPoster qrSvg={setup?.qrSvg} joinUrl={setup?.joinUrl} />

      <div className="flex min-h-0 min-w-0 flex-col self-stretch">
        <div className="grid content-start gap-[1.4vh]">
          <h1 id="join-title" className="font-display text-[clamp(2.2rem,5.2vw,6.2rem)] leading-[0.95]">
            Scan to join
          </h1>
          <QuizPicker quizzes={state.quizzes} selected={state.quizId} />
        </div>
        <Posse players={players} />
      </div>
    </section>
  );
}

const GREETINGS = ['Howdy!', 'Yeehaw!', 'Hey y’all!', 'Giddy up!'];
const GREETING_MS = 3100; // the hello's delay plus how long it shows (styles.css)

// Players who just walked in, to say hello for a moment. Nobody's greeted when the screen first
// loads, only those who join after.
function useNewcomers(players) {
  const [newcomers, setNewcomers] = useState(() => new Set());
  const seen = useRef(null);
  useEffect(() => {
    const ids = players.map((p) => p.id);
    const fresh = seen.current ? ids.filter((id) => !seen.current.has(id)) : [];
    seen.current = new Set(ids);
    if (fresh.length === 0) return;
    setNewcomers((s) => new Set([...s, ...fresh]));
    setTimeout(() => setNewcomers((s) => new Set([...s].filter((id) => !fresh.includes(id)))), GREETING_MS);
  }, [players]);
  return newcomers;
}

// Where players gather as they join: a stitched pen with the count on its tab. A few stand centre
// stage; more fill it out.
function Posse({ players }) {
  const connected = players.filter((p) => p.connected).length;
  const newcomers = useNewcomers(players);
  const motion = useSyncExternalStore(subscribeSettings, getSettings).level;

  return (
    <div className="relative mt-[5vh] flex min-h-[30vh] flex-1 flex-col rounded-[22px] border-3 border-ink bg-paper/80 outline-2 -outline-offset-9 outline-ink/25 outline-dashed">
      <h2 className="absolute top-0 left-[1.2em] z-10 -translate-y-1/2 rounded-full bg-ink px-[0.9em] py-[0.15em] text-[clamp(0.95rem,1.4vw,1.6rem)] font-semibold whitespace-nowrap text-paper">
        {players.length === 0 ? 'No players yet' : plural(connected, 'player')}
      </h2>
      {players.length === 0 ? (
        <EmptyPen tumbleweed={motion === 'full'} />
      ) : (
        // Each player is their character over a name tag. Characters drop in as players join and hop
        // about while they wait; the padding leaves room above for their hops and hellos.
        <ul
          className={`flex min-h-0 flex-1 flex-wrap content-center-safe justify-center-safe gap-x-[1.2vw] gap-y-[1.6vh] overflow-auto px-[1.4vw] pt-[2em] pb-[0.6em] [container-type:size] ${cardSize(players.length)}`}
        >
          {players.map((p) => (
            <li
              key={p.id}
              title={p.connected ? '' : 'Disconnected'}
              className={`flex w-max flex-col items-center ${p.connected ? '' : 'opacity-50 grayscale'}`}
            >
              <span className="relative">
                <LiveCharacter
                  id={p.character}
                  actor={p.id}
                  placement="lobby"
                  scale={players.length <= 6 ? 'hero' : 'small'}
                  mood={p.connected ? 'lively' : 'still'}
                  shadow
                  hover
                  className="w-(--card)"
                />
                {newcomers.has(p.id) && motion !== 'off' && <Howdy id={p.id} />}
                <button
                  type="button"
                  aria-label={`Remove ${p.name}`}
                  onClick={() => socket.emit('host:kick', { id: p.id })}
                  className="absolute -top-[0.3em] -right-[0.3em] grid size-[1.5em] place-items-center rounded-full border-2 border-ink/40 bg-paper text-[0.75em] leading-none opacity-60 hover:border-ink hover:opacity-100 focus-visible:opacity-100"
                >
                  <CrossIcon className="w-[70%]" />
                </button>
              </span>
              <span className="relative -mt-[0.5em] max-w-[max(var(--card),9em)] animate-chip-in truncate rounded-full border-3 border-ink bg-paper px-[0.65em] py-[0.05em] font-semibold shadow-drop-sm">
                {p.name}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// A speech bubble over a new player's character. Each player always says the same one.
function Howdy({ id }) {
  const pick = [...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % GREETINGS.length;
  return (
    <span
      aria-hidden="true"
      className="absolute bottom-full left-1/2 z-10 mb-[0.35em] -translate-x-1/2 animate-howdy rounded-[0.7em] border-2 border-ink bg-paper px-[0.55em] py-[0.1em] font-display text-[0.9em] whitespace-nowrap shadow-drop-sm motion-reduce:animate-none"
    >
      {GREETINGS[pick]}
      <span className="absolute top-full left-1/2 -mt-[0.28em] size-[0.55em] -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-ink bg-paper" />
    </span>
  );
}

// Before anyone joins: a ghost-town joke, with a tumbleweed rolling through now and then.
function EmptyPen({ tumbleweed }) {
  return (
    <div className="relative grid flex-1 place-items-center overflow-hidden rounded-[19px] px-[2vw] text-center [container-type:inline-size]">
      <div className="grid gap-[0.6vh]">
        <p className="text-[clamp(1.3rem,2.3vw,2.6rem)] leading-tight font-semibold">It’s a ghost town in here</p>
        <p className="text-[clamp(1rem,1.5vw,1.6rem)]">Scan the code to be the first one in.</p>
      </div>
      {tumbleweed && (
        // Rolls across with a shadow under it, hopping and spinning as it goes
        <span aria-hidden="true" className="absolute bottom-[10%] left-0 w-[clamp(40px,4.6vw,84px)] animate-tumble text-ink/65 [--roll:calc(100cqw+100%)]">
          <span className="absolute inset-x-[15%] -bottom-[8%] h-[14%] rounded-[50%] bg-ink/12" />
          <span className="block animate-hop">
            <TumbleweedIcon className="block w-full animate-spin [animation-duration:1.4s]" />
          </span>
        </span>
      )}
    </div>
  );
}

function TumbleweedIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <ellipse cx="24" cy="24" rx="19" ry="15" transform="rotate(20 24 24)" />
        <ellipse cx="24" cy="24" rx="17" ry="11" transform="rotate(-35 24 24)" />
        <ellipse cx="24" cy="24" rx="18" ry="8" transform="rotate(75 24 24)" />
        <ellipse cx="23" cy="25" rx="12" ry="16" transform="rotate(-10 24 24)" />
        <ellipse cx="25" cy="23" rx="9" ry="18" transform="rotate(50 24 24)" />
        <path d="M5.5 19.5 2 17.5M42 13l3-3.5M43.5 30.5l3.5 1M29.5 43.5l1 3.5M10.5 38.5 8 41.5M20 4.5 19 1" />
      </g>
    </svg>
  );
}

// The join QR code, pinned up like a wanted poster.
function WantedPoster({ qrSvg, joinUrl }) {
  return (
    <div className="grid -rotate-[1.2deg] justify-items-center gap-[1.2vh] rounded-[10px] border-4 border-ink bg-parchment px-[2vw] pt-[2.4vh] pb-[2.8vh] text-center shadow-drop-lg">
      <p aria-hidden="true" className="font-display text-[clamp(2rem,4.6vw,5.6rem)] leading-[0.9]">
        Wanted
      </p>
      {/* Room underneath for the address button, which hangs off the code's bottom edge */}
      <div className="relative mb-[0.9em] text-[clamp(0.75rem,0.95vw,1.05rem)]">
        <div
          role="img"
          aria-label="QR code to join the game"
          className="w-[min(24vw,44vh)] rounded-md border-3 border-ink bg-paper p-[clamp(10px,1.2vw,22px)] [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
          // Generated by the server from the join address.
          dangerouslySetInnerHTML={{ __html: qrSvg ?? '' }}
        />
        {joinUrl && <JoinAddress url={joinUrl} />}
      </div>
      <p aria-hidden="true" className="font-display text-[clamp(0.9rem,1.35vw,1.6rem)] leading-[1.25]">
        Quiz players
        <br />
        Reward: bragging rights
      </p>
    </div>
  );
}

// For anyone who can't scan: the address, tucked under a small button on the code's bottom edge,
// since a tunnel's address is too long to keep on screen. It drops down over the poster's small print.
function JoinAddress({ url }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      className="absolute top-full left-1/2 z-10 -mt-[1.05em] flex w-max -translate-x-1/2 flex-col items-center gap-[0.5em]"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="join-address"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-[0.35em] rounded-full border-2 border-ink bg-paper py-[0.2em] pr-[0.6em] pl-[0.85em] font-semibold shadow-drop-sm hover:bg-parchment active:translate-y-0.5 active:shadow-pressed"
      >
        Join address
        <ChevronIcon className={`w-[0.95em] transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <p
          id="join-address"
          className="max-w-[min(30vw,54vh)] origin-top animate-drop-in rounded-[10px] border-3 border-ink bg-paper px-[0.5em] py-[0.15em] text-[1.9em] leading-[1.15] font-bold wrap-anywhere text-bow-deep shadow-drop-sm"
        >
          {/* Long addresses wrap before a dot rather than mid-word */}
          {url
            .replace(/^https?:\/\//, '')
            .split('.')
            .map((part, i) => (
              <Fragment key={i}>
                {i > 0 && <wbr />}
                {i > 0 && '.'}
                {part}
              </Fragment>
            ))}
        </p>
      )}
    </div>
  );
}

function ChevronIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function QuizPicker({ quizzes, selected }) {
  return (
    <div role="group" aria-labelledby="quiz-label" className="mt-[2vh] flex flex-wrap items-center gap-[0.8em] text-[clamp(0.95rem,1.3vw,1.4rem)]">
      <span id="quiz-label" className="font-semibold">
        Quiz
      </span>
      <div className="flex flex-wrap gap-[0.5em]">
        {quizzes.length === 0 && 'No question banks yet. Run npm run setup to create one.'}
        {quizzes.map((quiz) => (
          <button
            key={quiz.id}
            type="button"
            aria-pressed={quiz.id === selected}
            onClick={() => socket.emit('host:selectQuiz', { quizId: quiz.id })}
            className="rounded-full border-2 border-ink bg-paper/75 px-[0.95em] py-[0.35em] font-semibold hover:bg-paper aria-pressed:bg-bow aria-pressed:text-paper"
          >
            {quiz.title} <span className="font-normal opacity-80">({quiz.count})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
