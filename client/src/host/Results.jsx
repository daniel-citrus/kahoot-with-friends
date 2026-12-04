import { Emblem } from '../shared/Emblem.jsx';
import { fmt } from '../shared/format.js';
import { StepBar } from './StepBar.jsx';
import { transitionsOn } from './transitions.js';

const TITLE = 'font-display text-[clamp(2rem,4.4vw,5.4rem)] leading-none';

export function Leaderboard({ state }) {
  const rise = !transitionsOn(); // a slide transition already brings the rows in
  return (
    <section className="grid content-start justify-items-center gap-[4vh] pt-[2vh]" aria-labelledby="board-title">
      <h1 id="board-title" className={TITLE}>
        Scoreboard
      </h1>
      <ol className="grid w-[min(72vw,1200px)] gap-[1.6vh]">
        {state.leaderboard.map((p, i) => {
          const climbed = p.prevRank ? p.prevRank - p.rank : 0;
          return (
            // Rows are stitched like leather tags
            <li
              key={p.id}
              style={rise ? { animationDelay: `${i * 70}ms` } : undefined}
              className={`grid ${rise ? 'animate-rise-in' : ''} grid-cols-[2em_1fr_auto_auto] items-center gap-[1vw] rounded-2xl border-3 border-ink px-[1.6vw] py-[1.2vh] text-[clamp(1.1rem,2.3vw,2.8rem)] font-semibold shadow-drop outline-2 -outline-offset-8 outline-ink/22 outline-dashed ${i === 0 ? 'bg-star' : 'bg-paper'}`}
            >
              <span className="font-display tabular-nums">{p.rank}</span>
              <span className="truncate">
                {p.name}
                {p.gained > 0 && <span className="ml-[0.6em] text-[0.55em] font-medium opacity-75">+{fmt(p.gained)}</span>}
              </span>
              <span aria-label={climbed > 0 ? `Up ${climbed}` : undefined} className="min-w-[3.5em] text-right text-[0.6em] font-semibold text-leaf">
                {climbed > 0 ? `▲ ${climbed}` : ''}
              </span>
              <span className="font-display tabular-nums">{fmt(p.score)}</span>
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
    <section className="grid grid-rows-[auto_1fr_auto] justify-items-center gap-[2vh] pb-[10vh]" aria-labelledby="podium-title">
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
          <li key={p.id}>
            <span className="mr-[0.4em] font-display">{p.rank}</span>
            {p.name} <span>{fmt(p.score)}</span>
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
        {/* The winner gets the hat */}
        {place === 1 && <Emblem className="mx-auto mb-[0.8vh] block w-[clamp(64px,7vw,150px)]" />}
        <p className="text-[clamp(1.2rem,2.6vw,3.2rem)] leading-[1.05] font-bold wrap-anywhere">{player?.name ?? '–'}</p>
        <p className="font-display text-[clamp(0.9rem,1.6vw,1.8rem)] text-bow-deep">{player ? fmt(player.score) : '0'}</p>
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
