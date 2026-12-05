import { CHARACTERS } from '@lib/characters.js';
import { LiveCharacter, play } from '../anim/index.ts';
import { CheckIcon } from '../shared/Marks.jsx';

// The page around a character grid: as wide as a tablet allows, wider still when the screen is
// turned sideways, and tighter on a sideways phone so the whole cast fits without scrolling.
export const PICKER_PAGE =
  'mx-auto flex w-full max-w-[46rem] flex-1 flex-col gap-4 px-4 pt-5 pb-6 max-[359px]:pt-3 max-[359px]:pb-3 landscape:max-w-[60rem] short:gap-2 short:pt-3 short:pb-3';
export const PICKER_TITLE = 'text-[clamp(1.8rem,9vw,2.8rem)] leading-none font-bold short:text-[1.75rem]';

// The characters to pick from: four to a row on a phone held upright, eight on a screen turned
// sideways, each a sticker with the character's name. Ones other players have are greyed out with
// the player's name instead, until every character is taken and players have to share (the
// server's rule too). Characters wiggle under the mouse and pop when tapped.
// `taken` lists { character, player } for everyone in the game; `mine` is this player's own;
// `picking` is the one just tapped, while the server confirms it.
export function CharacterGrid({ taken, mine = null, picking = null, onPick }) {
  const holders = new Map(taken.filter((t) => t.character !== mine).map((t) => [t.character, t.player]));
  const full = CHARACTERS.every((c) => holders.has(c.id));
  return (
    <>
      {full && <p className="-mt-1 font-semibold text-pretty short:mt-0">Every character is taken, so pick any one to share.</p>}
      <ul aria-busy={Boolean(picking)} className="grid grid-cols-4 gap-1.5 min-[360px]:gap-2 min-[400px]:gap-2.5 landscape:min-[560px]:grid-cols-8">
        {CHARACTERS.map((c) => {
          const holder = full ? null : holders.get(c.id);
          const chosen = c.id === (picking ?? mine);
          return (
            <li key={c.id}>
              <button
                type="button"
                disabled={Boolean(holder)}
                aria-pressed={chosen}
                aria-label={holder ? `${c.name}, taken by ${holder}` : c.name}
                onClick={() => {
                  play(`grid:${c.id}`, 'grid', 'select');
                  onPick(c.id);
                }}
                className={`relative flex h-full w-full touch-manipulation flex-col items-center rounded-2xl border-3 border-ink/12 bg-paper px-1 pt-1.5 pb-2 shadow-[0_3px_0_rgb(59_30_28/0.14)] transition-[translate,background-color,border-color,box-shadow,opacity] duration-150 enabled:hover:border-ink/40 enabled:active:translate-y-0.5 enabled:active:shadow-none aria-pressed:border-ink aria-pressed:bg-paper aria-pressed:shadow-drop-sm disabled:border-transparent disabled:bg-paper/35 disabled:shadow-none short:pb-1.5 ${picking && !chosen ? 'opacity-45' : ''}`}
              >
                <LiveCharacter
                  id={c.id}
                  actor={`grid:${c.id}`}
                  placement="grid"
                  mood="still"
                  hover={!holder}
                  className={`w-[86%] ${holder ? 'opacity-35 grayscale' : ''}`}
                />
                {holder ? (
                  <span className="mt-0.5 max-w-full truncate rounded-full bg-ink px-1.5 py-px text-[clamp(0.68rem,2.7vw,0.95rem)] leading-tight font-semibold text-paper short:text-[0.8rem]">
                    {holder}
                  </span>
                ) : (
                  <span
                    aria-hidden="true"
                    className="mt-0.5 line-clamp-2 text-center text-[clamp(0.68rem,2.7vw,1rem)] leading-[1.1] font-semibold text-balance short:text-[0.8rem]"
                  >
                    {c.name}
                  </span>
                )}
                {chosen && (
                  <span aria-hidden="true" className="absolute -top-2 -right-2 grid size-6 animate-badge-in place-items-center rounded-full border-2 border-ink bg-bow text-paper shadow-drop-sm">
                    <CheckIcon className="w-3.5" />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
