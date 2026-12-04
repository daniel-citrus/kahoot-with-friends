import { useRef, useState } from 'react';
import { Logo } from '../shared/Emblem.jsx';
import { BUTTON, INPUT } from '../shared/palette.js';
import { NAME_KEY, store } from './storage.js';

const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

export function JoinScreen({ title, error, busy, onJoin }) {
  const [name, setName] = useState(() => store.get(NAME_KEY) ?? '');
  const [blank, setBlank] = useState(false);
  const input = useRef();
  // Size the logo so its longest word fits the phone's width.
  const longestWord = Math.max(3, ...title.split(/\s+/).map((word) => word.length));

  const submit = (e) => {
    e.preventDefault();
    const clean = name.trim();
    setBlank(!clean);
    if (!clean) return input.current.focus();
    onJoin(clean);
  };

  return (
    <main className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center gap-8 px-4 pt-5 pb-6">
      <Logo
        as="h1"
        stacked
        title={title}
        className="text-center wrap-anywhere text-[clamp(2.2rem,var(--fit),5.4rem)]"
        style={{ '--fit': `${Math.floor(84 / longestWord)}vw` }}
      />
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
          enterKeyHint="go"
          spellCheck={false}
          className={INPUT}
        />
        <button type="submit" disabled={busy} className={`${BUTTON} mt-2 px-4 py-[0.7em] text-[1.3rem]`}>
          Join game
        </button>
        <p role="alert" className="min-h-[1.4em] font-semibold text-bow-deep">
          {blank ? 'Enter a name to join.' : error}
        </p>
      </form>
      {IS_LOCAL && (
        <a href="/host" className="text-center font-semibold underline underline-offset-4">
          Open the host screen
        </a>
      )}
    </main>
  );
}
