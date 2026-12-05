import { useCallback, useEffect, useRef, useState } from 'react';
import { checkBoot, msLeft, socket, withDeadline } from '../shared/socket.js';
import { useFrame } from '../shared/hooks.js';
import { fmt, nextStep } from '../shared/format.js';
import { OPTION_COLORS } from '../shared/palette.js';
import { PauseIcon } from '../shared/PauseIcon.jsx';
import { CheckIcon, CrossIcon } from '../shared/Marks.jsx';
import { createPlayerCues, dispatch, LiveCharacter } from '../anim/index.ts';
import { ID_KEY, NAME_KEY, store } from './storage.js';
import { messageFor } from './messages.js';
import { JoinScreen } from './JoinScreen.jsx';
import { LobbyScreen } from './LobbyScreen.jsx';
import { AnswerScreen } from './AnswerScreen.jsx';
import { PointsTally } from './PointsTally.jsx';

// Message tones recolor the whole phone so the result reads at a glance.
const TONE_LOOK = {
  right: 'bg-cactus',
  wrong: 'bg-bow text-paper',
  gold: 'bg-star',
  'locked-0': 'bg-bow text-paper',
  'locked-1': 'bg-star',
  'locked-2': 'bg-denim',
  'locked-3': 'bg-melody',
};
const TONE_HEX = {
  right: '#7ccc8b',
  wrong: '#d42f48',
  gold: '#ffc93c',
  ...Object.fromEntries(OPTION_COLORS.map((c, i) => [`locked-${i}`, c.hex])),
};
const DARK_TONES = ['wrong', 'locked-0'];
const cueAnimations = createPlayerCues();

export function PlayerApp() {
  const [online, setOnline] = useState(true);
  const [title, setTitle] = useState('');
  const [state, setState] = useState(null);
  const [join, setJoin] = useState(null); // { error, field, busy } while the join form is showing
  const [taken, setTaken] = useState([]); // who has which character
  const playerId = useRef(store.get(ID_KEY));
  const lastState = useRef(null); // the server's previous state, to animate what changed
  const joining = useRef(false); // a name and character were just sent, so the character drops in

  // `field` says which step the error is about: 'name' or 'character'
  const showJoin = useCallback((error = '', field = null) => {
    lastState.current = null;
    setState(null);
    setJoin({ error, field, busy: false });
  }, []);

  const handleJoin = useCallback(
    (res) => {
      const fresh = joining.current;
      joining.current = false;
      if (res.ok) {
        playerId.current = res.playerId;
        store.set(ID_KEY, res.playerId);
        if (fresh) dispatch([{ key: `join:${res.playerId}`, actor: res.playerId, at: 'phone', reaction: 'join', exact: true }]);
        return; // the server's next state takes it from here
      }
      playerId.current = null;
      store.remove(ID_KEY);
      showJoin(res.error === 'expired' ? '' : res.error, res.field);
    },
    [showJoin],
  );

  useEffect(() => {
    const onConnect = () => {
      setOnline(true);
      if (playerId.current) socket.emit('player:join', { playerId: playerId.current }, handleJoin);
      else showJoin();
    };
    const onDisconnect = () => setOnline(false);
    const onMeta = ({ title, bootId }) => {
      checkBoot(bootId);
      setTitle(title);
      document.title = title;
    };
    const onKicked = () => {
      playerId.current = null;
      store.remove(ID_KEY);
      showJoin('The host removed you from the game.');
    };
    const onState = (next) => {
      dispatch(cueAnimations(lastState.current, next));
      lastState.current = next;
      setJoin(null);
      setState(withDeadline(next));
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('meta', onMeta);
    socket.on('kicked', onKicked);
    socket.on('characters', setTaken);
    socket.on('state', onState);
    if (socket.connected) onConnect();
    else socket.connect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('meta', onMeta);
      socket.off('kicked', onKicked);
      socket.off('characters', setTaken);
      socket.off('state', onState);
    };
  }, [handleJoin, showJoin]);

  const submitJoin = (name, character) => {
    store.set(NAME_KEY, name);
    joining.current = true;
    setJoin({ error: '', field: null, busy: true });
    socket.emit('player:join', { name, character }, handleJoin);
  };

  const answer = (choice) => {
    if (state?.phase !== 'question' || state.answer != null) return;
    navigator.vibrate?.(30);
    dispatch([{ actor: state.me.id, at: 'phone', reaction: 'answerSubmit' }]); // a hop as "Locked in" comes up
    setState((s) => ({ ...s, answer: choice })); // show "Locked in" right away; the server's next state confirms it
    socket.emit('player:answer', { choice });
  };

  const msg = state ? messageFor(state) : null;
  // A pause covers the screen only while a question is open, since nobody can answer. At other
  // times the result or place stays up and the countdown under it says it's paused.
  const paused = Boolean(state?.paused) && !join && state.phase === 'question';
  const tone = paused ? null : (msg?.tone ?? null);
  let screen = 'connecting';
  if (join) screen = 'join';
  else if (state?.phase === 'lobby') screen = 'lobby';
  else if (state) screen = msg ? 'message' : 'answer';

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]').content = TONE_HEX[tone] ?? '#fff0f6';
  }, [tone]);

  return (
    <div
      className={`flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] transition-colors duration-300 ${TONE_LOOK[tone] ?? ''}`}
    >
      {state && screen !== 'join' && (
        <header
          className={`flex items-center justify-between gap-3 border-b-3 px-4 py-3 text-[1.05rem] font-semibold ${!tone ? 'border-ink bg-paper' : `border-transparent ${DARK_TONES.includes(tone) ? 'bg-ink/25' : 'bg-white/35'}`}`}
        >
          <span className="flex min-w-0 items-center gap-2">
            {/* Ponders while the answers are up, and gets nervous as the clock runs down */}
            <LiveCharacter id={state.me.character} actor={state.me.id} placement="header" scale="mini" mood={screen === 'answer' ? 'thinking' : 'still'} className="-my-1.5 w-9" />
            <span className="truncate">{state.me.name}</span>
          </span>
          <span className="flex-none font-bold tabular-nums">
            <span className="sr-only">Your score: </span>
            {fmt(state.me.score)}
          </span>
        </header>
      )}

      {screen === 'connecting' && (
        <main className="flex flex-1 items-center justify-center px-4 text-xl font-semibold">
          <p>Connecting to the game…</p>
        </main>
      )}
      {screen === 'join' && <JoinScreen title={title} join={join} taken={taken} onJoin={submitJoin} />}
      {screen === 'lobby' && <LobbyScreen me={state.me} taken={taken} />}
      {(screen === 'answer' || screen === 'message') && (
        // Inert while paused, but still mounted so a half-made answer survives the pause
        <div inert={paused} className="flex flex-1 flex-col">
          {screen === 'answer' && <AnswerScreen key={state.question.index} q={state.question} clock={state} actor={state.me.id} onAnswer={answer} />}
          {screen === 'message' && <MessageScreen msg={msg} me={state.me} />}
          {screen === 'message' && <NextUp state={state} />}
        </div>
      )}

      {paused && (
        <div
          role="status"
          className="fixed inset-0 z-10 flex flex-col items-center justify-center gap-3.5 gingham px-4 text-center transition-opacity duration-200 starting:opacity-0"
        >
          <PauseIcon className="w-14" />
          <h1 className="text-[clamp(2.2rem,11vw,3.4rem)] leading-none font-bold">Paused</h1>
          <p className="max-w-[30ch] text-xl leading-[1.35]">The host paused the game. Hang tight.</p>
        </div>
      )}

      {!online && (
        <p
          role="status"
          className="fixed inset-x-0 bottom-0 z-20 border-t-3 border-ink bg-bow px-4 py-3 text-center font-semibold text-paper transition-[translate] duration-[240ms] ease-[var(--ease-pop)] starting:translate-y-full"
        >
          Reconnecting…
        </p>
      )}
    </div>
  );
}

// Countdown to whatever happens next, under the message. Uses the current text color so it
// reads on every tone.
function NextUp({ state }) {
  const seconds = useRef();
  const bar = useRef();
  let label = state.timed ? nextStep(state) : null;
  if (label && state.paused) {
    label = (
      <span role="status" className="inline-flex items-center gap-1.5">
        <PauseIcon className="w-[0.9em]" />
        Paused
      </span>
    );
  }
  useFrame(() => {
    if (!bar.current) return;
    const left = msLeft(state);
    seconds.current.textContent = Math.ceil(left / 1000);
    bar.current.style.transform = `scaleX(${left / state.durationMs})`;
  });
  if (!label) return null;
  return (
    <div className="grid gap-2 px-4 pb-6">
      <p className="flex justify-between text-lg font-semibold">
        <span>{label}</span>
        <span ref={seconds} className="numerals" />
      </p>
      <div className="h-2.5 overflow-hidden rounded-full border-2 border-current">
        <span ref={bar} className="block h-full origin-left bg-current" />
      </div>
    </div>
  );
}

function MessageScreen({ msg, me }) {
  const key = JSON.stringify(msg);
  return (
    // Clipped sideways: a bonus stamping in starts wider than the phone. Sideways phones put the
    // character beside the words instead of above them.
    <main
      aria-live="polite"
      className="flex flex-1 flex-col items-center justify-center gap-3.5 overflow-x-clip px-4 pt-5 pb-6 text-center short:flex-row short:gap-[6vw] short:py-3"
    >
      {/* The character stays while messages change under it, reacting to each one, with the badge
          pinned to its corner. Smaller when points and bonuses need the room. */}
      <div className="relative flex-none">
        <LiveCharacter
          id={msg.character}
          actor={me.id}
          placement="phone"
          scale="hero"
          mood={msg.mood}
          crown={Boolean(msg.crown)}
          crownDelay={0.3}
          shadow
          className={`transition-[width] duration-300 ${msg.tally?.bonuses.length ? 'w-[min(30vw,120px,17vh)]' : 'w-[min(42vw,180px,24vh)]'} short:w-[min(34vh,150px)]`}
        />
        {(msg.badge != null || msg.mark) && (
          <span
            key={key}
            className={`absolute -right-[18%] bottom-0 inline-grid h-[64px] min-w-[64px] animate-rise-in place-items-center rounded-full border-4 border-ink bg-paper px-[12px] text-[1.9rem] leading-none text-ink shadow-drop-sm ${/^\d+$/.test(msg.badge) ? 'numerals text-[2.1rem]' : 'font-display'}`}
          >
            {msg.mark === 'right' && <CheckIcon className="w-[30px]" />}
            {msg.mark === 'wrong' && <CrossIcon className="w-[28px]" />}
            {msg.mark && <span className="sr-only">{msg.mark === 'right' ? 'Right' : 'Wrong'}</span>}
            {msg.badge}
          </span>
        )}
      </div>
      {/* A new key remounts the parts, replaying their entrance only when the message changes */}
      <div key={key} className="flex flex-col items-center gap-3.5 short:min-w-0 short:items-start short:text-left">
        <h1 className="animate-rise-in text-[clamp(2.2rem,11vw,3.4rem)] leading-none font-bold text-balance">{msg.title}</h1>
        {msg.tally && <PointsTally {...msg.tally} />}
        {msg.big != null && <p className="animate-rise-in text-[clamp(3.4rem,20vw,6rem)] leading-none numerals short:text-[5rem]">{msg.big}</p>}
        {msg.body && <p className="max-w-[30ch] animate-rise-in text-xl leading-[1.35] text-pretty">{msg.body}</p>}
      </div>
    </main>
  );
}
