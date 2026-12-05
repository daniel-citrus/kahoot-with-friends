import { CHARACTERS } from '@lib/characters.js';
import { LiveCharacter, play } from '../anim/index.ts';

// The characters to pick from, four to a row. Ones other players have are greyed out with their
// names, until every character is taken and players have to share (the server's rule too).
// `taken` lists { character, player } for everyone in the game; `mine` is this player's own.
// Characters wiggle under the mouse and pop when tapped.
export function CharacterGrid({ taken, mine = null, picking = null, onPick }) {
  const holders = new Map(taken.filter((t) => t.character !== mine).map((t) => [t.character, t.player]));
  const full = CHARACTERS.every((c) => holders.has(c.id));
  return (
    <ul className="grid grid-cols-4 gap-2">
      {CHARACTERS.map((c) => {
        const holder = full ? null : holders.get(c.id);
        return (
          <li key={c.id}>
            <button
              type="button"
              disabled={Boolean(holder)}
              aria-pressed={c.id === (picking ?? mine)}
              aria-label={holder ? `${c.name}, taken by ${holder}` : c.name}
              onClick={() => {
                play(`grid:${c.id}`, 'grid', 'select');
                onPick(c.id);
              }}
              className="relative grid w-full place-items-center rounded-2xl border-3 border-transparent bg-paper/45 p-1 transition-[translate,background-color] duration-150 enabled:active:translate-y-0.5 aria-pressed:border-ink aria-pressed:bg-paper aria-pressed:shadow-drop-sm"
            >
              <LiveCharacter id={c.id} actor={`grid:${c.id}`} placement="grid" mood="still" hover={!holder} className={`w-full ${holder ? 'opacity-30 grayscale' : ''}`} />
              {holder && (
                <span className="absolute inset-x-0.5 bottom-1 truncate rounded-full bg-ink px-1.5 py-px text-center text-xs font-semibold text-paper">
                  {holder}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
