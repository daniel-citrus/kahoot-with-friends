import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { checkBoot, socket, withDeadline } from '../shared/socket.js';
import { Logo } from '../shared/Emblem.jsx';
import { PauseIcon, PlayIcon } from '../shared/PauseIcon.jsx';
import { BUTTON, QUIET_BUTTON } from '../shared/palette.js';
import { createHostCues, dispatch, toggleAnimations } from '../anim/index.ts';
import { Lobby } from './Lobby.jsx';
import { Opening } from './Opening.jsx';
import { Round } from './Round.jsx';
import { Leaderboard, Podium } from './Results.jsx';
import { MotionButton } from './MotionButton.jsx';
import { SoundButton } from './SoundButton.jsx';
import { cueChange, initSounds, toggleSound } from './sounds.js';
import { changeInPlace, changeSlide, slideOf, transitionsOn } from './transitions.js';

const ROUND_PHASES = ['intro', 'question', 'reveal'];
const PAUSABLE = ['opening', 'intro', 'question', 'reveal', 'leaderboard'];
const SLIDE_LEAD = 0.7; // seconds a slide transition takes, which characters on the new slide wait out
const cueAnimations = createHostCues();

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
  const latest = useRef(null); // the newest state from the server
  const slide = useRef(null); // the slide on screen
  const shownPhase = useRef(null); // and the phase it shows
  const swapping = useRef(false); // a new slide is waiting for the browser to picture the old one

  useEffect(() => {
    initSounds();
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
    const onState = (next) => {
      cueChange(latest.current, next);
      const newSlide = latest.current && slideOf(latest.current) !== slideOf(next);
      dispatch(cueAnimations(latest.current, next, { lead: newSlide && transitionsOn() ? SLIDE_LEAD : 0 }));
      latest.current = withDeadline(next);
      if (swapping.current) return; // the slide change under way shows the newest state when it runs
      const show = () => {
        swapping.current = false;
        slide.current = slideOf(latest.current);
        shownPhase.current = latest.current.phase;
        setState(latest.current);
      };
      if (slide.current === null) return show();
      const sameSlide = slide.current === slideOf(next);
      if (sameSlide && shownPhase.current === next.phase) return show();
      // A new slide gets a transition; a question moving on (answers opening or closing) glides in place
      swapping.current = true;
      (sameSlide ? changeInPlace : changeSlide)(() => flushSync(show));
    };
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

  // Ending asks first, since it can't be undone. The question stays up while the host decides.
  const [confirmEnd, setConfirmEnd] = useState(false);
  const endButton = useRef();
  const refocusEnd = useRef(false); // put focus back on "End game" after "Keep playing"
  const keepPlaying = useRef();
  keepPlaying.current = () => {
    if (!confirmEnd) return;
    refocusEnd.current = true;
    setConfirmEnd(false);
  };
  useEffect(() => {
    if (!canPause) setConfirmEnd(false); // the quiz ended some other way
  }, [canPause]);
  useEffect(() => {
    if (confirmEnd || !refocusEnd.current) return;
    refocusEnd.current = false;
    endButton.current?.focus();
  }, [confirmEnd]);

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
      } else if (e.key === 'm' || e.key === 'M') {
        toggleSound();
      } else if ((e.key === 'a' || e.key === 'A') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        toggleAnimations();
      } else if (e.key === 'Escape') {
        keepPlaying.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const phase = state?.phase ?? 'connecting';
  const q = state?.question;

  return (
    <>
      <div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)_auto] gap-[2vh] px-[3vw] pt-[2.2vh] pb-[3vh]">
        {/* The logo bar and the buttons stay put while slides change under them */}
        <header className="flex min-h-[5vh] items-center justify-between gap-[2vw] [view-transition-name:header]">
          <Logo title={title} className="text-[clamp(1.4rem,2.4vw,2.6rem)]" />
          <div className="flex items-center gap-[1vw]">
            <p key={q?.index} className="animate-swap-in text-[clamp(1rem,1.7vw,1.9rem)] font-semibold tabular-nums">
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
            <MotionButton />
            <SoundButton />
          </div>
        </header>

        {phase === 'lobby' && <Lobby state={state} setup={setup} />}
        {phase === 'opening' && <Opening state={state} title={title} />}
        {ROUND_PHASES.includes(phase) && <Round state={state} />}
        {phase === 'leaderboard' && <Leaderboard state={state} />}
        {phase === 'podium' && <Podium state={state} />}

        {state && (
          // The buttons get their own strip at the bottom, so nothing on the screen can run under them
          <div className="flex items-center justify-end gap-[1vw] text-[clamp(1rem,1.6vw,1.8rem)] [view-transition-name:controls]">
            {/* Away from Next, so it's hard to hit by mistake */}
            {canPause && !confirmEnd && (
              <button ref={endButton} type="button" onClick={() => setConfirmEnd(true)} className={`${QUIET_BUTTON} mr-auto px-[1.1em] py-[0.6em]`}>
                End game
              </button>
            )}
            {canPause && confirmEnd && (
              <div role="group" aria-labelledby="end-question" className="mr-auto flex items-center gap-[1vw]">
                <p id="end-question" className="font-semibold">
                  End the game now? The scores so far are final.
                </p>
                <button type="button" onClick={() => socket.emit('host:end')} className={`${BUTTON} px-[1.1em] py-[0.6em]`}>
                  End game
                </button>
                <button type="button" autoFocus onClick={() => keepPlaying.current()} className={`${QUIET_BUTTON} px-[1.1em] py-[0.6em]`}>
                  Keep playing
                </button>
              </div>
            )}
            {/* Pausing only stops the clock; everything stays on screen */}
            {canPause && !confirmEnd && (
              <button type="button" onClick={() => togglePause.current()} className={`${QUIET_BUTTON} px-[1.1em] py-[0.6em]`}>
                {paused ? <PlayIcon className="w-[1em]" /> : <PauseIcon className="w-[1em]" />}
                {paused ? 'Resume' : 'Pause'}
              </button>
            )}
            {phase !== 'opening' && phase !== 'intro' && !confirmEnd && (
              <button
                type="button"
                disabled={!canAdvance}
                onClick={() => advance.current()}
                className={`${BUTTON} px-[1.5em] py-[0.6em]`}
              >
                {/* The label eases in each time it changes */}
                <span key={nextLabel(state, connected)} className="inline-block animate-swap-in">
                  {nextLabel(state, connected)}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {!online && (
        <p
          role="status"
          className="fixed inset-x-0 bottom-0 z-40 border-t-3 border-ink bg-bow px-4 py-3 text-center font-semibold text-paper transition-[translate] duration-[240ms] ease-[var(--ease-pop)] starting:translate-y-full"
        >
          Lost connection to the game server. Reconnecting…
        </p>
      )}
    </>
  );
}
