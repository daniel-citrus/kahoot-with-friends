// Sound effects for the big screen. Only the host plays them, so the room hears one speaker instead
// of a dozen phones. Web Audio rather than <audio> so cues start on time and can overlap.

// Each sound's volume, balanced by ear: the files are all normalized to the same peak, but a burst of
// cheering sounds far louder than a whoosh. Sounds that repeat (joins, the countdown) sit lower.
const VOLUME = {
  join: 0.4,
  question: 1,
  go: 1,
  tick: 0.55,
  right: 0.58,
  wrong: 0.6,
  reveal: 1,
  scoreboard: 0.75,
  drumroll: 0.9,
  fanfare: 1,
  cheer: 0.35,
};

const MUTED_KEY = 'popquiz.muted';

let ctx = null;
let output = null;
const buffers = new Map();
const playing = new Set();
const listeners = new Set();
let muted = readMuted();

function readMuted() {
  try {
    return localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

const notify = () => listeners.forEach((listener) => listener());

// Loads every sound. Browsers keep audio locked until someone clicks or presses a key on the page,
// so the first gesture unlocks it; until then cues are skipped rather than saved up.
export function initSounds() {
  if (ctx) return;
  ctx = new AudioContext();
  output = ctx.createGain();
  output.gain.value = 0.8;
  output.connect(ctx.destination);
  ctx.onstatechange = notify;
  for (const name of Object.keys(VOLUME)) {
    fetch(`/sfx/${name}.mp3`)
      .then((res) => res.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => buffers.set(name, buffer))
      .catch(() => {}); // a missing sound just stays quiet
  }
  const unlock = () => {
    ctx.resume().then(() => {
      document.removeEventListener('pointerdown', unlock, true);
      document.removeEventListener('keydown', unlock, true);
    });
  };
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('keydown', unlock, true);
}

export function play(name, delay = 0) {
  const buffer = buffers.get(name);
  if (muted || !buffer || ctx.state !== 'running') return;
  const gain = ctx.createGain();
  gain.gain.value = VOLUME[name];
  gain.connect(output);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(gain);
  source.onended = () => playing.delete(source);
  playing.add(source);
  source.start(ctx.currentTime + delay);
}

function stopAll() {
  playing.forEach((source) => source.stop());
  playing.clear();
}

// Plays whatever a new state from the server calls for.
export function cueChange(prev, next) {
  if (!prev) return; // a page opened mid-game comes in quietly
  if (prev.phase === 'podium' && next.phase !== 'podium') stopAll(); // "Play again" cuts the cheering
  if (next.phase === 'lobby') {
    if (prev.phase === 'lobby' && next.players.length > prev.players.length) play('join');
    return;
  }
  if (next.phase === prev.phase && next.question?.index === prev.question?.index) return;
  switch (next.phase) {
    case 'opening':
      // A drum roll while the sign drops and everyone rides in, ending as "Let's ride!" stamps on (Opening.jsx)
      play('drumroll', 0.3);
      return play('go', 3);
    case 'intro':
      return play('question');
    case 'question':
      return play('go');
    case 'reveal':
      if (next.question.type === 'poll') return play('reveal');
      return play(next.players.some((p) => p.result?.correct) ? 'right' : 'wrong');
    case 'leaderboard':
      return play('scoreboard');
    case 'podium':
      // Timed to the podium: the drum roll runs while third and second rise, and the horns and
      // cheering land as the winner's block goes up (Results.jsx)
      play('drumroll');
      play('fanfare', 2.5);
      return play('cheer', 2.8);
  }
}

// Whether sound is actually coming out: not muted, and unlocked by a click or key press.
export const soundOn = () => !muted && ctx?.state === 'running';

export function subscribeSound(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Turns sound off, or on. Turning it on also unlocks it, since this runs inside a click or key press.
export function toggleSound() {
  muted = soundOn();
  try {
    localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {}
  if (!muted) ctx.resume();
  notify();
}
