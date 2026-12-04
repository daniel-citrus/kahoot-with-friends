import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { checkBoot, msLeft, socket, withDeadline } from '../shared/socket.js';
import { useFrame } from '../shared/hooks.js';
import { fmt, nextStep } from '../shared/format.js';
import { OPTION_COLORS } from '../shared/palette.js';
import { PauseIcon } from '../shared/PauseIcon.jsx';
import { CharacterArt } from '../shared/CharacterArt.jsx';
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

export function PlayerApp() {
  const [online, setOnline] = useState(true);
  const [title, setTitle] = useState('');
  const [state, setState] = useState(null);
  const [join, setJoin] = useState(null); // { error, field, busy } while the join form is showing
  const [taken, setTaken] = useState([]); // who has which character
  const playerId = useRef(store.get(ID_KEY));

  // `field` says which step the error is about: 'name' or 'character'
  const showJoin = useCallback((error = '', field = null) => {
    setState(null);
    setJoin({ error, field, busy: false });
  }, []);

  const handleJoin = useCallback(
    (res) => {
      if (res.ok) {
        playerId.current = res.playerId;
        store.set(ID_KEY, res.playerId);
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
    setJoin({ error: '', field: null, busy: true });
    socket.emit('player:join', { name, character }, handleJoin);
  };

  const answer = (choice) => {
    if (state?.phase !== 'question' || state.answer != null) return;
    navigator.vibrate?.(30);
    setState((s) => ({ ...s, answer: choice })); // show "Locked in" right away; the server's next state confirms it
    socket.emit('player:answer', { choice });
  };

  const msg = state ? messageFor(state) : null;
  const paused = Boolean(state?.paused) && !join;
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
            <CharacterArt id={state.me.character} className="-my-1.5 w-9" />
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
          {screen === 'answer' && <AnswerScreen key={state.question.index} q={state.question} clock={state} onAnswer={answer} />}
          {screen === 'message' && <MessageScreen msg={msg} />}
          {screen === 'message' && <NextUp state={state} />}
        </div>
      )}

      {paused && (
        <div role="status" className="fixed inset-0 z-10 flex flex-col items-center justify-center gap-3.5 gingham px-4 text-center">
          <PauseIcon className="w-14" />
          <h1 className="text-[clamp(2.2rem,11vw,3.4rem)] leading-none font-bold">Paused</h1>
          <p className="max-w-[30ch] text-xl leading-[1.35]">The host paused the game. Hang tight.</p>
        </div>
      )}

      {!online && (
        <p role="status" className="fixed inset-x-0 bottom-0 z-20 border-t-3 border-ink bg-bow px-4 py-3 text-center font-semibold text-paper">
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
  const label = state.timed ? nextStep(state) : null;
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
        <span ref={seconds} className="font-bold tabular-nums" />
      </p>
      <div className="h-2.5 overflow-hidden rounded-full border-2 border-current">
        <span ref={bar} className="block h-full origin-left bg-current" />
      </div>
    </div>
  );
}

function MessageScreen({ msg }) {
  return (
    // Clipped sideways: a bonus stamping in starts wider than the phone
    <main aria-live="polite" className="flex flex-1 flex-col items-center justify-center gap-3.5 overflow-x-clip px-4 pt-5 pb-6 text-center">
      {/* A new key remounts the parts, replaying their entrance only when the message changes */}
      <Fragment key={JSON.stringify(msg)}>
        {msg.character && <CharacterArt id={msg.character} className="w-[min(44vw,190px)] animate-rise-in" />}
        {msg.badge != null && (
          <span className="inline-grid h-[92px] min-w-[92px] animate-rise-in place-items-center rounded-full border-4 border-ink bg-paper px-[18px] font-display text-[2.6rem] leading-none text-ink shadow-drop">
            {msg.badge}
          </span>
        )}
        <h1 className="animate-rise-in text-[clamp(2.2rem,11vw,3.4rem)] leading-none font-bold text-balance">{msg.title}</h1>
        {msg.tally && <PointsTally {...msg.tally} />}
        {msg.big != null && (
          <p className="animate-rise-in font-display text-[clamp(3.4rem,20vw,6rem)] leading-none tabular-nums">{msg.big}</p>
        )}
        {msg.body && <p className="max-w-[30ch] animate-rise-in text-xl leading-[1.35] text-pretty">{msg.body}</p>}
      </Fragment>
    </main>
  );
}
