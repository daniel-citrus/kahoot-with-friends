import { useEffect, useRef, useState } from 'react';
import { checkBoot, socket, withDeadline } from '../shared/socket.js';
import { Logo } from '../shared/Emblem.jsx';
import { PauseIcon, PlayIcon } from '../shared/PauseIcon.jsx';
import { BUTTON, QUIET_BUTTON } from '../shared/palette.js';
import { Lobby } from './Lobby.jsx';
import { Round } from './Round.jsx';
import { Leaderboard, Podium } from './Results.jsx';

const ROUND_PHASES = ['intro', 'question', 'reveal'];
const PAUSABLE = ['intro', 'question', 'reveal', 'leaderboard'];

function nextLabel(state, connected) {
  switch (state.phase) {
    case 'lobby': return connected === 0 ? 'Waiting for players' : 'Start quiz';
    case 'question': return 'End question';
    case 'reveal': return state.isLast ? 'See final results' : 'Show scoreboard';
    case 'leaderboard': return 'Next question';
    case 'podium': return 'Play again';
    default: return '';
  }
}

export function HostApp() {
  const [online, setOnline] = useState(true);
  const [title, setTitle] = useState('');
  const [setup, setSetup] = useState(null); // { joinUrl, qrSvg }
  const [state, setState] = useState(null);

  useEffect(() => {
    const onConnect = () => {
      setOnline(true);
      socket.emit('host:hello');
    };
    const onDisconnect = () => setOnline(false);
    const onMeta = ({ title, bootId }) => {
      checkBoot(bootId);
      setTitle(title);
      document.title = `${title} host`;
    };
    const onState = (next) => setState(withDeadline(next));
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('meta', onMeta);
    socket.on('setup', setSetup);
    socket.on('state', onState);
    if (socket.connected) onConnect();
    else socket.connect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('meta', onMeta);
      socket.off('setup', setSetup);
      socket.off('state', onState);
    };
  }, []);

  const connected = state ? state.players.filter((p) => p.connected).length : 0;
  const canAdvance = Boolean(state) && !(state.phase === 'lobby' && (connected === 0 || !state.quizId));

  const paused = Boolean(state?.paused);
  const canPause = Boolean(state) && PAUSABLE.includes(state.phase);

  const togglePause = useRef();
  togglePause.current = () => {
    if (canPause) socket.emit('host:pause', { paused: !paused });
  };

  const advance = useRef();
  advance.current = () => {
    if (!canAdvance) return;
    if (state.phase === 'lobby') socket.emit('host:start', { quizId: state.quizId });
    else socket.emit('host:next', { from: state.phase });
  };

  useEffect(() => {
    const onKey = (e) => {
      // Space and Enter already activate a focused button, so only take them when nothing is focused.
      const onControl = e.target instanceof Element && Boolean(e.target.closest('button, input, a'));
      if (e.key === 'ArrowRight' || (!onControl && (e.key === ' ' || e.key === 'Enter'))) {
        e.preventDefault();
        advance.current();
      } else if (e.key === 'p' || e.key === 'P') {
        togglePause.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const phase = state?.phase ?? 'connecting';
  const q = state?.question;

  return (
    <>
      <div className="grid h-dvh grid-rows-[auto_1fr] gap-[2vh] px-[3vw] pt-[2.2vh] pb-[3vh]">
        <header className="flex min-h-[5vh] items-center justify-between gap-[2vw]">
          <Logo title={title} className="text-[clamp(1.4rem,2.4vw,2.6rem)]" />
          <div className="flex items-center gap-[1vw]">
            <p className="text-[clamp(1rem,1.7vw,1.9rem)] font-semibold tabular-nums">
              {q ? `Question ${q.index + 1} of ${q.total}` : ''}
            </p>
            {phase === 'lobby' && document.fullscreenEnabled && (
              <button
                type="button"
                onClick={() => document.documentElement.requestFullscreen?.()}
                className="rounded-full border-2 border-ink/55 bg-paper/70 px-[1em] py-[0.35em] text-[clamp(0.85rem,1.1vw,1.2rem)] font-semibold hover:border-ink"
              >
                Full screen
              </button>
            )}
          </div>
        </header>

        {phase === 'lobby' && <Lobby state={state} setup={setup} />}
        {ROUND_PHASES.includes(phase) && <Round state={state} />}
        {phase === 'leaderboard' && <Leaderboard state={state} />}
        {phase === 'podium' && <Podium state={state} />}

        {state && (
          <div className="fixed right-[3vw] bottom-[3vh] z-10 flex items-center gap-[1vw] text-[clamp(1rem,1.6vw,1.8rem)]">
            {/* Pausing only stops the clock; everything stays on screen */}
            {canPause && (
              <button type="button" onClick={() => togglePause.current()} className={`${QUIET_BUTTON} px-[1.1em] py-[0.6em]`}>
                {paused ? <PlayIcon className="w-[1em]" /> : <PauseIcon className="w-[1em]" />}
                {paused ? 'Resume' : 'Pause'}
              </button>
            )}
            {phase !== 'intro' && (
              <button
                type="button"
                disabled={!canAdvance}
                onClick={() => advance.current()}
                className={`${BUTTON} px-[1.5em] py-[0.6em]`}
              >
                {nextLabel(state, connected)}
              </button>
            )}
          </div>
        )}
      </div>

      {!online && (
        <p role="status" className="fixed inset-x-0 bottom-0 z-40 border-t-3 border-ink bg-bow px-4 py-3 text-center font-semibold text-paper">
          Lost connection to the game server. Reconnecting…
        </p>
      )}
    </>
  );
}
