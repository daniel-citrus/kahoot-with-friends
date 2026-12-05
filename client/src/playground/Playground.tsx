import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import gsap from 'gsap';
import { CHARACTERS } from '@lib/characters.js';
import { LiveCharacter } from '../anim/LiveCharacter.tsx';
import { createHostCues, hostTimeLow, type HostPlayer, type HostState } from '../anim/cues.ts';
import { dispatch, forgetPlayed, play, subscribePlays, type PlayLog } from '../anim/director.ts';
import { clearEffects, particleCount } from '../anim/fx/layer.ts';
import { REACTION_PRIORITY } from '../anim/priority.ts';
import { getSettings, subscribeSettings, updateSettings, type MotionMode } from '../anim/settings.ts';
import type { AnimEvent, Mood, Placement, ReactionName, Scale } from '../anim/types.ts';
import { Rail } from '../host/Rail.jsx';
import { Leaderboard, Podium } from '../host/Results.jsx';

// The animation playground (npm run dev, then /playground). Preview any reaction on any characters,
// run the real game choreography through the real cue functions and host screens, and try the
// speed, intensity, particle and reduced-motion settings. Changes here aren't saved.

type Layout = 'stage' | 'rail' | 'board' | 'podium';

const LAYOUTS: { id: Layout; label: string; placement: Placement }[] = [
  { id: 'stage', label: 'Stage', placement: 'stage' },
  { id: 'rail', label: 'Player list', placement: 'rail' },
  { id: 'board', label: 'Scoreboard', placement: 'board' },
  { id: 'podium', label: 'Podium', placement: 'podium' },
];

const GROUPS: { title: string; reactions: ReactionName[] }[] = [
  { title: 'Lobby and taps', reactions: ['join', 'select', 'hover', 'gameStart', 'newQuestion', 'answerPick', 'answerSubmit'] },
  { title: 'Opening', reactions: ['rideIn', 'rideOff'] },
  { title: 'Answers', reactions: ['correct', 'incorrect', 'voted', 'timeUp', 'fastest', 'streak2', 'streak3', 'streak5', 'streakLost'] },
  { title: 'Scoreboard', reactions: ['roundEnd', 'rankUp', 'rankDown', 'overtake', 'firstPlace'] },
  { title: 'Finale', reactions: ['podiumEnter', 'place3', 'place2', 'place1', 'finale'] },
];

const NAMES = ['Ana', 'Ben', 'Cleo', 'Dev', 'Eli', 'Fay', 'Gus', 'Hana', 'Ivo', 'Jun', 'Kai', 'Lia', 'Max', 'Nia', 'Oli', 'Pia', 'Quin', 'Rae', 'Sol', 'Tess'];
const MOODS: Mood[] = ['still', 'calm', 'lively', 'thinking', 'waiting', 'happy'];
const MODES: MotionMode[] = ['auto', 'full', 'reduced', 'off'];

interface CastMember {
  id: string;
  name: string;
  character: string;
}

const right = (points: number, fastest = false) => ({ answered: true, correct: true, points, speedPoints: points, bonuses: [], fastest });
const wrong = { answered: true, correct: false, points: 0, speedPoints: 0, bonuses: [] };
const silent = { answered: false, correct: false, points: 0 };

function hostPlayer(p: CastMember, extra: Partial<HostPlayer> & { name?: string } = {}): HostPlayer & { name: string } {
  return { id: p.id, name: p.name, character: p.character, connected: true, score: 0, answered: true, streak: 0, result: null, ...extra };
}

/** A question and its reveal with a spread of results: streaks, a fastest answer, misses, a timeout. */
function mixedRound(cast: CastMember[]) {
  let fastestGiven = false;
  const rows = cast.map((p, i) => {
    const roll = (i * 0.618 + Math.random() * 0.5) % 1;
    if (roll < 0.12) return { p, before: 4, after: 5, result: right(1250) };
    if (roll < 0.26) return { p, before: 2, after: 3, result: right(1100) };
    if (roll < 0.4) return { p, before: 1, after: 2, result: right(950) };
    if (roll < 0.6) {
      const fastest = !fastestGiven;
      fastestGiven = true;
      return { p, before: 0, after: 1, result: right(fastest ? 990 : 700, fastest) };
    }
    if (roll < 0.72) return { p, before: 3, after: 0, result: wrong };
    if (roll < 0.9) return { p, before: 0, after: 0, result: wrong };
    return { p, before: 0, after: 0, result: silent };
  });
  const question = { index: 3, type: 'single' };
  const base = { leaderboard: null, podium: null, question, answeredCount: cast.length, activeCount: cast.length };
  const prev: HostState = { ...base, phase: 'question', players: rows.map(({ p, before }) => hostPlayer(p, { streak: before })) };
  const next = {
    ...base,
    phase: 'reveal',
    players: rows.map(({ p, after, result }) => hostPlayer(p, { streak: after, result, answered: result.answered, score: result.points })),
  };
  return { prev, next };
}

const shuffled = <T,>(list: T[]) => [...list].sort(() => Math.random() - 0.5);

export function Playground() {
  const settings = useSyncExternalStore(subscribeSettings, getSettings);
  const [picked, setPicked] = useState<string[]>(['acorn-fox', 'star-bear', 'raincoat-frog', 'raccoon', 'chick', 'clover']);
  const [count, setCount] = useState(6);
  const [scale, setScale] = useState<Scale>('hero');
  const [mood, setMood] = useState<Mood>('lively');
  const [crown, setCrown] = useState(false);
  const [crowd, setCrowd] = useState(true);
  const [layout, setLayout] = useState<Layout>('stage');
  const [run, setRun] = useState(0); // remounts the stage, for replays
  const [joined, setJoined] = useState<number | null>(null); // during a join wave, how many have arrived
  const [railState, setRailState] = useState<ReturnType<typeof mixedRound>['next'] | null>(null);
  const [boardState, setBoardState] = useState<object | null>(null);
  const [podiumState, setPodiumState] = useState<object | null>(null);
  const [log, setLog] = useState<(PlayLog & { n: number })[]>([]);
  const meter = useMeter();

  const pool = picked.length ? picked : [CHARACTERS[0].id];
  const cast: CastMember[] = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: NAMES[i % NAMES.length], character: pool[i % pool.length] }));
  const placement = LAYOUTS.find((l) => l.id === layout)!.placement;

  useEffect(() => {
    let n = 0;
    return subscribePlays((entry) => setLog((list) => [{ ...entry, n: n++ }, ...list].slice(0, 14)));
  }, []);

  // The join wave mounts one character at a time; each drops in as it appears
  useEffect(() => {
    if (joined === null) return;
    if (joined >= cast.length) return void setJoined(null);
    const p = cast[joined];
    dispatch([{ actor: p.id, at: 'stage', reaction: 'join', exact: true }]);
    const t = setTimeout(() => setJoined(joined + 1), 380 / settings.speed);
    return () => clearTimeout(t);
  }, [joined]); // eslint-disable-line react-hooks/exhaustive-deps

  const fire = (reaction: ReactionName, extra: Partial<AnimEvent> = {}) => {
    const targets = crowd ? cast : cast.slice(0, 1);
    dispatch(targets.map((p, i) => ({ actor: p.id, at: placement, reaction, delay: crowd ? i * 0.07 : 0, crowd: targets.length, ...extra })));
  };

  /** Runs real cues for a state change; on the stage, events meant for the player list play there. */
  const cue = (prev: HostState, next: HostState) => {
    forgetPlayed();
    const events = createHostCues()(prev, next);
    dispatch(layout === 'stage' ? events.map((e) => (e.at === 'rail' ? { ...e, at: 'stage' as const } : e)) : events);
  };

  const reset = () => {
    gsap.globalTimeline.getChildren(false, true, true).forEach((t) => t.kill());
    clearEffects();
    forgetPlayed();
    setJoined(null);
    setRun((r) => r + 1);
  };

  const sims: { label: string; run: () => void }[] = [
    {
      label: 'Players join',
      run: () => {
        setLayout('stage');
        setJoined(0);
      },
    },
    {
      label: 'Game starts',
      run: () => {
        const players = cast.map((p) => hostPlayer(p));
        cue({ phase: 'lobby', players, question: null, leaderboard: null, podium: null }, { phase: 'intro', players, question: { index: 0, type: 'single' }, leaderboard: null, podium: null });
      },
    },
    {
      label: 'Answers lock in',
      run: () => dispatch(shuffled(cast).map((p, i) => ({ actor: p.id, at: placement, reaction: 'answerSubmit', delay: i * 0.35 + Math.random() * 0.3, exact: true }))),
    },
    {
      label: 'Time runs low',
      run: () => {
        const state = { phase: 'question', question: { index: 0, type: 'single' }, leaderboard: null, podium: null, players: cast.map((p, i) => hostPlayer(p, { answered: i % 2 === 1 })) };
        [5, 3, 1].forEach((s, i) => gsap.delayedCall(i * 1.6, () => dispatch(hostTimeLow(state, s).map((e) => ({ ...e, at: placement })))));
      },
    },
    {
      label: 'Reveal: mixed results',
      run: () => {
        const { prev, next } = mixedRound(cast);
        if (layout === 'rail') setRailState(next);
        cue(prev, next);
      },
    },
    {
      label: 'Scoreboard shuffle',
      run: () => {
        setLayout('board');
        const top = cast.slice(0, 5);
        const before = shuffled(top.map((_, i) => i + 1));
        const rows = top.map((p, i) => ({ ...p, rank: i + 1, prevRank: before[i] + (i === 4 ? 2 : 0), score: 5000 - i * 700, gained: 600 + Math.round(Math.random() * 400) }));
        const state = { phase: 'leaderboard', players: [], question: { index: 3, total: 9, type: 'single' }, leaderboard: rows, podium: null, timed: false };
        setBoardState(state);
        setRun((r) => r + 1);
        cue({ phase: 'reveal', players: [], question: state.question, leaderboard: null, podium: null }, state);
      },
    },
    {
      label: 'Final podium',
      run: () => {
        setLayout('podium');
        const rows = cast.slice(0, 8).map((p, i) => ({ ...p, rank: i + 1, score: 9000 - i * 850 }));
        const state = { phase: 'podium', players: [], question: null, leaderboard: null, podium: rows };
        setPodiumState(state);
        setRun((r) => r + 1);
        cue({ phase: 'reveal', players: [], question: { index: 9, type: 'single' }, leaderboard: null, podium: null }, state);
      },
    },
    {
      label: 'Everyone celebrates',
      run: () => dispatch(cast.map((p, i) => ({ actor: p.id, at: placement, reaction: 'finale', delay: i * 0.15, crowd: cast.length, exact: true }))),
    },
  ];

  // Interruption checks, played on the first character; the log shows what was started or blocked
  const first = cast[0].id;
  const later = (seconds: number, reaction: ReactionName) => gsap.delayedCall(seconds, () => play(first, placement, reaction));
  const checks: { label: string; run: () => void }[] = [
    { label: 'Hover, then a right answer (takes over)', run: () => (play(first, placement, 'hover'), later(0.15, 'correct')) },
    { label: 'Podium win, then hover and a miss (both ignored)', run: () => (play(first, placement, 'place1'), later(0.4, 'hover'), later(0.8, 'incorrect')) },
    { label: 'Right, then wrong (same priority takes over)', run: () => (play(first, placement, 'correct'), later(0.35, 'incorrect')) },
  ];

  const shown = joined === null ? cast : cast.slice(0, joined);

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(300px,380px)_1fr] max-md:grid-cols-1">
      <aside className="grid content-start gap-5 overflow-y-auto border-r-3 border-ink bg-paper px-4 py-4 text-[0.95rem] max-md:border-r-0 max-md:border-b-3 md:max-h-dvh">
        <header>
          <h1 className="font-display text-2xl leading-none">Animation playground</h1>
          <p className="mt-1 text-sm">Development only. Nothing here is saved.</p>
          <p className="mt-2 font-semibold tabular-nums" aria-live="off">
            {meter.fps} fps · {meter.particles} particles
          </p>
        </header>

        <Section title="Characters">
          <div className="grid grid-cols-8 gap-1">
            {CHARACTERS.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.name}
                aria-label={c.name}
                aria-pressed={picked.includes(c.id)}
                onClick={() => setPicked((list) => (list.includes(c.id) ? list.filter((x) => x !== c.id) : [...list, c.id]))}
                className="rounded-lg border-2 border-transparent bg-white/40 p-0.5 opacity-55 aria-pressed:border-ink aria-pressed:bg-white aria-pressed:opacity-100"
              >
                <img src={`/characters/${c.id}.webp`} alt="" className="block w-full" />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip onClick={() => setPicked(CHARACTERS.map((c) => c.id))}>All</Chip>
            <Chip onClick={() => setPicked([])}>None</Chip>
            {[1, 4, 8, 12, 20].map((n) => (
              <Chip key={n} pressed={count === n} onClick={() => setCount(n)}>
                {n} on stage
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="Look">
          <Row label="Layout">
            {LAYOUTS.map((l) => (
              <Chip key={l.id} pressed={layout === l.id} onClick={() => setLayout(l.id)}>
                {l.label}
              </Chip>
            ))}
          </Row>
          <Row label="Size">
            {(['mini', 'small', 'hero'] as Scale[]).map((s) => (
              <Chip key={s} pressed={scale === s} onClick={() => setScale(s)}>
                {s}
              </Chip>
            ))}
          </Row>
          <Row label="Idle mood">
            {MOODS.map((m) => (
              <Chip key={m} pressed={mood === m} onClick={() => setMood(m)}>
                {m}
              </Chip>
            ))}
          </Row>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={crown} onChange={(e) => setCrown(e.target.checked)} /> Crown on the first character
          </label>
        </Section>

        <Section title="Settings">
          <Row label="Motion">
            {MODES.map((m) => (
              <Chip key={m} pressed={settings.mode === m} onClick={() => updateSettings({ mode: m })}>
                {m}
              </Chip>
            ))}
          </Row>
          <p className="-mt-1 text-sm">Playing: {settings.level}</p>
          <Slider label="Speed" value={settings.speed} min={0.25} max={2} onChange={(speed) => updateSettings({ speed })} />
          <Slider label="Intensity" value={settings.intensity} min={0.3} max={1.6} onChange={(intensity) => updateSettings({ intensity })} />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={settings.particles} onChange={(e) => updateSettings({ particles: e.target.checked })} /> Particle effects
          </label>
        </Section>

        <Section title="Game moments">
          <div className="flex flex-wrap gap-1.5">
            {sims.map((s) => (
              <Chip key={s.label} onClick={s.run}>
                {s.label}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="Reactions">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={crowd} onChange={(e) => setCrowd(e.target.checked)} /> Whole crowd, staggered (otherwise the first character)
          </label>
          {GROUPS.map((g) => (
            <div key={g.title}>
              <h3 className="mb-1 font-semibold">{g.title}</h3>
              <div className="flex flex-wrap gap-1.5">
                {g.reactions.map((r) => (
                  <Chip key={r} title={`Priority ${REACTION_PRIORITY[r]}`} onClick={() => fire(r, r === 'correct' || r === 'fastest' ? { points: 850 } : {})}>
                    {r}
                  </Chip>
                ))}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3].map((level) => (
              <Chip key={level} onClick={() => fire('timeLow', { level })}>
                nervous {level}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="Interruptions">
          <div className="grid gap-1.5">
            {checks.map((c) => (
              <Chip key={c.label} onClick={c.run}>
                {c.label}
              </Chip>
            ))}
          </div>
          <ol className="grid gap-0.5 font-mono text-xs" aria-label="Reactions log">
            {log.map((e) => (
              <li key={e.n} className={e.started ? '' : 'text-bow-deep'}>
                {e.actor} {e.reaction}{' '}
                {e.queued
                  ? `waiting for ${e.other} to finish`
                  : e.started
                    ? e.other
                      ? `started, cutting off ${e.other}`
                      : 'started'
                    : e.other
                      ? `ignored: ${e.other} is playing`
                      : 'ignored: animations are off'}
              </li>
            ))}
          </ol>
        </Section>

        <Chip onClick={reset}>Reset everything</Chip>
      </aside>

      <main className="relative grid min-h-[70dvh] place-items-center overflow-hidden p-6" key={run}>
        {layout === 'stage' && (
          <ul className="flex max-w-[1100px] flex-wrap items-end justify-center gap-x-8 gap-y-10 pt-16">
            {shown.map((p, i) => (
              <li key={p.id} className="grid justify-items-center gap-1">
                <LiveCharacter
                  id={p.character}
                  actor={p.id}
                  placement="stage"
                  scale={scale}
                  mood={mood}
                  shadow
                  hover
                  crown={crown && i === 0}
                  className={{ mini: 'w-12', small: 'w-24', hero: 'w-40' }[scale]}
                />
                <span className="rounded-full border-2 border-ink bg-paper px-2 text-sm font-semibold">{p.name}</span>
              </li>
            ))}
          </ul>
        )}
        {layout === 'rail' && (
          <div className="grid h-[80dvh] w-[clamp(240px,24vw,380px)] text-[18px]">
            <Rail
              state={
                railState && railState.players.length === cast.length
                  ? railState
                  : { phase: 'question', question: { index: 0, type: 'single' }, answeredCount: 0, activeCount: cast.length, players: cast.map((p) => hostPlayer(p, { answered: false })) }
              }
            />
          </div>
        )}
        {layout === 'board' && <div className="w-full">{boardState ? <Leaderboard state={boardState} /> : <Hint>Run “Scoreboard shuffle”.</Hint>}</div>}
        {layout === 'podium' && <div className="grid h-[85dvh] w-full">{podiumState ? <Podium state={podiumState} /> : <Hint>Run “Final podium”.</Hint>}</div>}
      </main>
    </div>
  );
}

function useMeter() {
  const [meter, setMeter] = useState({ fps: 0, particles: 0 });
  useEffect(() => {
    let frames = 0;
    let since = performance.now();
    const tick = () => {
      frames++;
      const now = performance.now();
      if (now - since < 500) return;
      setMeter({ fps: Math.round((frames * 1000) / (now - since)), particles: particleCount() });
      frames = 0;
      since = now;
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);
  return meter;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <h2 className="border-b-2 border-ink/20 pb-1 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <span className="font-semibold">{label}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Chip({ children, pressed, title, onClick }: { children: ReactNode; pressed?: boolean; title?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={pressed}
      onClick={onClick}
      className="rounded-full border-2 border-ink bg-white/70 px-2.5 py-0.5 text-left font-semibold hover:bg-white aria-pressed:bg-bow aria-pressed:text-paper"
    >
      {children}
    </button>
  );
}

function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="grid grid-cols-[5.5em_1fr_3em] items-center gap-2">
      <span className="font-semibold">{label}</span>
      <input type="range" min={min} max={max} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="text-right tabular-nums">{value.toFixed(2)}×</span>
    </label>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="text-center text-xl font-semibold">{children}</p>;
}
