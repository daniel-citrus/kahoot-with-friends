import { useState, useSyncExternalStore } from 'react';
import { characterById } from '@lib/characters.js';
import { QUIET_BUTTON } from '../shared/palette.js';
import { animationsOn, getSettings, LiveCharacter, subscribeSettings, toggleAnimations } from '../anim/index.ts';
import { socket } from '../shared/socket.js';
import { CharacterGrid, PICKER_PAGE, PICKER_TITLE } from './CharacterGrid.jsx';

// Waiting for the host to start: the player's character, which they can swap until the game begins.
export function LobbyScreen({ me, taken }) {
  const [changing, setChanging] = useState(false);
  const [picking, setPicking] = useState(null);
  const [error, setError] = useState('');
  const mine = characterById(me.character);

  const pick = (id) => {
    if (picking) return;
    if (id === me.character) return setChanging(false);
    setPicking(id);
    setError('');
    socket.emit('player:character', { character: id }, (res) => {
      setPicking(null);
      if (res.ok) setChanging(false);
      else setError(res.error);
    });
  };

  if (changing) {
    return (
      // On a phone turned sideways, "Keep" moves up beside the heading so the grid gets the height
      <main className={`${PICKER_PAGE} short:flex-row short:flex-wrap short:items-center`}>
        <h1 className={`${PICKER_TITLE} short:flex-1`}>Pick a new character</h1>
        <div className="short:order-2 short:basis-full">
          <CharacterGrid taken={taken} mine={me.character} picking={picking} onPick={pick} />
        </div>
        <p role="alert" className="min-h-[1.4em] font-semibold text-bow-deep short:order-3 short:basis-full">
          {error}
        </p>
        <button type="button" onClick={() => setChanging(false)} className={`${QUIET_BUTTON} px-5 py-2.5 text-lg short:order-1 short:py-1.5`}>
          {mine ? `Keep ${mine.name}` : 'Cancel'}
        </button>
      </main>
    );
  }

  return (
    // Sideways phones put the character beside the words
    <main className="flex flex-1 flex-col items-center justify-center gap-3.5 px-4 pt-5 pb-6 text-center short:flex-row short:gap-[6vw] short:py-3">
      {/* Drops in on joining, pops and spins on a swap (cued in anim/cues.ts), and hops about while waiting */}
      <LiveCharacter
        id={me.character}
        actor={me.id}
        placement="phone"
        scale="hero"
        mood="lively"
        shadow
        alt={mine?.name}
        className="w-[min(52vw,230px)] short:w-[min(52vh,210px)]"
      />
      <div className="flex flex-col items-center gap-3.5 short:items-start short:text-left">
        <h1 className="text-[clamp(2.2rem,11vw,3.4rem)] leading-none font-bold text-balance">Howdy, partner!</h1>
        <p className="max-w-[30ch] text-xl leading-[1.35] text-pretty">You’re in. Watch the big screen. The game starts soon.</p>
        <button
          type="button"
          onClick={() => {
            setError('');
            setChanging(true);
          }}
          className={`${QUIET_BUTTON} mt-2 px-5 py-2.5 text-lg`}
        >
          Change character
        </button>
        <MotionToggle />
      </div>
    </main>
  );
}

// For anyone who'd rather the characters kept still. Phones set to reduce motion get gentle
// pulses instead of jumping without this.
function MotionToggle() {
  useSyncExternalStore(subscribeSettings, getSettings);
  const on = animationsOn();
  return (
    <button type="button" onClick={toggleAnimations} className="mt-1 font-semibold underline underline-offset-4">
      {on ? 'Turn off animations' : 'Turn animations back on'}
    </button>
  );
}
