import { useState, useSyncExternalStore } from 'react';
import { characterById } from '@lib/characters.js';
import { QUIET_BUTTON } from '../shared/palette.js';
import { animationsOn, getSettings, LiveCharacter, subscribeSettings, toggleAnimations } from '../anim/index.ts';
import { socket } from '../shared/socket.js';
import { CharacterGrid } from './CharacterGrid.jsx';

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
      <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col gap-4 px-4 pt-5 pb-6">
        <h1 className="text-[clamp(2rem,10vw,2.8rem)] leading-none font-bold">Pick a new character</h1>
        <CharacterGrid taken={taken} mine={me.character} picking={picking} onPick={pick} />
        <p role="alert" className="min-h-[1.4em] font-semibold text-bow-deep">
          {error}
        </p>
        <button type="button" onClick={() => setChanging(false)} className={`${QUIET_BUTTON} px-5 py-2.5 text-lg`}>
          {mine ? `Keep ${mine.name}` : 'Cancel'}
        </button>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3.5 px-4 pt-5 pb-6 text-center">
      {/* Drops in on joining, pops and spins on a swap (cued in anim/cues.ts), and hops about while waiting */}
      <LiveCharacter id={me.character} actor={me.id} placement="phone" scale="hero" mood="lively" shadow alt={mine?.name} className="w-[min(52vw,230px)]" />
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
