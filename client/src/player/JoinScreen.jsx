import { useEffect, useRef, useState } from 'react';
import { Logo } from '../shared/Emblem.jsx';
import { BUTTON, INPUT } from '../shared/palette.js';
import { CharacterGrid, PICKER_PAGE, PICKER_TITLE } from './CharacterGrid.jsx';
import { NAME_KEY, store } from './storage.js';

const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

// Joining takes two steps: a name, then a character. Tapping a character joins the game.
export function JoinScreen({ title, join, taken, onJoin }) {
  const [name, setName] = useState(() => store.get(NAME_KEY) ?? '');
  const [step, setStep] = useState('name');
  const [picked, setPicked] = useState(null);
  const backToName = useRef(false); // focus the name box when it comes back
  const nameError = join.field === 'character' ? '' : join.error;
  // Counts the server's turn-downs, so the message shakes again even when it says the same thing
  const [turnedDown, setTurnedDown] = useState(0);
  useEffect(() => {
    if (join.error) setTurnedDown((n) => n + 1);
  }, [join]);

  // The server turned the name down (someone has it), so ask again
  useEffect(() => {
    if (join.field !== 'name') return;
    backToName.current = true;
    setStep('name');
  }, [join]);

  if (step === 'character') {
    const pick = (id) => {
      if (join.busy) return;
      setPicked(id);
      onJoin(name, id);
    };
    const back = () => {
      backToName.current = true;
      setStep('name');
    };
    return (
      <CharacterStep name={name} taken={taken} picking={join.busy ? picked : null} error={join.field === 'character' ? join.error : ''} shake={turnedDown} onPick={pick} onBack={back} />
    );
  }

  return <NameStep title={title} name={name} setName={setName} error={nameError} shake={turnedDown} backToName={backToName} onNext={() => setStep('character')} />;
}

function CharacterStep({ name, taken, picking, error, shake, onPick, onBack }) {
  const heading = useRef();
  useEffect(() => heading.current.focus(), []); // so screen readers hear the new step
  return (
    <main className={PICKER_PAGE}>
      <button type="button" onClick={onBack} className="-my-2 self-start py-2 font-semibold underline underline-offset-4">
        Change name
      </button>
      <div className="short:flex short:items-baseline short:gap-4">
        <h1 ref={heading} tabIndex={-1} className={`${PICKER_TITLE} outline-none`}>
          Pick your character
        </h1>
        <p className="mt-1.5 text-pretty min-[380px]:mt-2 min-[380px]:text-lg short:mt-0">Howdy, {name}! Tap who you want to be.</p>
      </div>
      <CharacterGrid taken={taken} picking={picking} onPick={onPick} />
      <p key={shake} role="alert" className={`min-h-[1.4em] font-semibold text-bow-deep ${error ? 'animate-shake' : ''}`}>
        {error}
      </p>
    </main>
  );
}

function NameStep({ title, name, setName, error, shake, backToName, onNext }) {
  const [blank, setBlank] = useState(false);
  const [blankTries, setBlankTries] = useState(0); // so a second empty submit shakes too
  const input = useRef();
  useEffect(() => {
    if (!backToName.current) return;
    backToName.current = false;
    input.current.focus();
  }, [backToName]);
  // Size the logo so its longest word fits the phone's width.
  const longestWord = Math.max(3, ...title.split(/\s+/).map((word) => word.length));

  const submit = (e) => {
    e.preventDefault();
    const clean = name.trim();
    setBlank(!clean);
    if (!clean) {
      setBlankTries((n) => n + 1);
      return input.current.focus();
    }
    setName(clean);
    onNext();
  };

  return (
    // Side by side on a phone turned sideways, so the form isn't pushed below the fold
    <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center gap-8 px-4 pt-5 pb-6 short:max-w-[50rem] short:flex-row short:items-center short:gap-[6vw] short:py-3">
      <Logo
        as="h1"
        stacked
        title={title}
        className="text-center wrap-anywhere text-[clamp(2.2rem,var(--fit),5.4rem)] short:flex-1 short:text-[clamp(2.4rem,14vh,4rem)]"
        style={{ '--fit': `${Math.floor(84 / longestWord)}vw` }}
      />
      <div className="grid gap-8 short:flex-1 short:gap-3">
        <form onSubmit={submit} noValidate className="grid gap-3">
          <label htmlFor="name" className="text-lg font-semibold">
            Your name
          </label>
          <input
            id="name"
            ref={input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={16}
            autoComplete="nickname"
            autoCapitalize="words"
            enterKeyHint="next"
            spellCheck={false}
            className={INPUT}
          />
          <button type="submit" className={`${BUTTON} mt-2 px-4 py-[0.7em] text-[1.3rem]`}>
            Next: pick a character
          </button>
          <p key={`${shake}-${blankTries}`} role="alert" className={`min-h-[1.4em] font-semibold text-bow-deep ${blank || error ? 'animate-shake' : ''}`}>
            {blank ? 'Enter a name to join.' : error}
          </p>
        </form>
        {IS_LOCAL && (
          <a href="/host" className="text-center font-semibold underline underline-offset-4">
            Open the host screen
          </a>
        )}
      </div>
    </main>
  );
}
