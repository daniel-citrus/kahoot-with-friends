import { useEffect } from 'react';
import { plural } from '../shared/format.js';
import { hold, LiveCharacter, openingSchedule } from '../anim/index.ts';
import { PausedPill } from './PausedPill.jsx';

// The opening, in seconds from when it mounts: the quiz's title drops in on a sign hung from ropes and
// swings to rest while everyone's character gallops in under it and skids to a stop. They leap as
// "Let's ride!" stamps on, wind up and dash off to the first question, and the rush of air sets the
// sign swinging again. A slide transition brings the screen in for its first moments, so the sign
// waits until that's mostly done. The riders' moves are reactions (rideIn and rideOff in
// anim/reactions.ts) cued at the times in anim/cues.ts; host/sounds.js times the drum roll and the
// stamp's sound to these, and server.js gives it 5.5 s in all.
const AT = { drop: 0.35, swing: 0.75, go: 3, gust: 4.1 };

export function Opening({ state, title }) {
  const riders = state.players.filter((p) => p.connected);
  const n = riders.length;

  // A pause holds the riders mid-move, and their moves still to come
  useEffect(() => {
    hold('opening', state.paused);
    return () => hold('opening', false);
  }, [state.paused]);

  return (
    // Bleeds to the screen's edges so riders come and go off it, and clips there so the sign drops
    // from out of sight. A pause holds everything where it is.
    <section
      aria-labelledby="opening-title"
      className={`-mx-[3vw] grid min-h-0 grid-rows-[minmax(0,1fr)_auto] overflow-clip px-[3vw] ${state.paused ? '[&_*]:[animation-play-state:paused]!' : ''}`}
    >
      <div className="grid place-items-center">
        <div style={{ animationDelay: `${AT.drop}s` }} className="animate-sign-drop">
          {/* Swings from far above, where the ropes are tied, so it sways rather than rocks, and again
              in the riders' wake */}
          <div style={{ animationDelay: `${AT.gust}s` }} className="origin-[50%_-50vh] animate-gust">
            <div style={{ animationDelay: `${AT.swing}s` }} className="relative origin-[50%_-50vh] animate-swing">
              <Rope className="left-[14%]" />
              <Rope className="left-[86%]" />
              <div className="relative w-[min(72vw,1250px)] rounded-[18px] border-4 border-ink bg-parchment px-[4vw] pt-[5vh] pb-[5vh] text-center shadow-drop-lg outline-2 -outline-offset-10 outline-ink/25 outline-dashed">
                <p className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink px-[0.9em] py-[0.15em] text-[clamp(0.95rem,1.5vw,1.7rem)] font-semibold whitespace-nowrap text-paper">
                  {title ? `${title} presents` : 'Now playing'}
                </p>
                <h1 id="opening-title" className="font-display text-[clamp(2.4rem,5.8vw,7rem)] leading-none text-balance">
                  {state.quiz.title}
                </h1>
                <p className="mt-[2.4vh] text-[clamp(1rem,1.8vw,2rem)] font-semibold">
                  {plural(state.quiz.count, 'question')} · {plural(n, 'player')}
                </p>
                <PausedPill paused={state.paused} className="absolute bottom-0 left-[2.5vw] translate-y-1/2" />
                <p
                  style={{ animationDelay: `${AT.go}s` }}
                  className="absolute right-[2.5vw] bottom-0 translate-y-1/2 -rotate-6 animate-stamp rounded-[0.35em] border-3 border-ink bg-bow px-[0.6em] py-[0.1em] font-display text-[clamp(1.4rem,2.8vw,3.4rem)] whitespace-nowrap text-paper shadow-drop-sm"
                >
                  Let’s ride!
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* The posse, on a dirt track along the bottom, each out of sight until it sets off */}
      <ul
        style={{ '--n': n }}
        className="flex items-end justify-center gap-[0.8vw] border-b-4 border-dashed border-ink/20 pt-[4vh] pb-[0.6vh]"
      >
        {riders.map((p, i) => (
          <li key={p.id} style={{ animationDuration: `${openingSchedule(i, n).setOff}s` }} className="animate-offstage">
            <LiveCharacter
              id={p.character}
              actor={p.id}
              placement="opening"
              scale={n <= 8 ? 'hero' : 'small'}
              mood="lively"
              shadow
              className="block w-[min(7.5vw,14vh,calc(72vw/var(--n)))]"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

// One of the sign's ropes, running up out of sight, with the ring it's tied to
function Rope({ className = '' }) {
  return (
    <span aria-hidden="true" className={`absolute top-0 z-10 flex -translate-x-1/2 flex-col items-center ${className}`}>
      <span className="absolute bottom-full left-1/2 h-[100vh] w-[clamp(7px,0.6vw,12px)] -translate-x-1/2 rope" />
      <span className="size-[clamp(14px,1.2vw,22px)] -translate-y-1/2 rounded-full border-3 border-ink bg-star" />
    </span>
  );
}
