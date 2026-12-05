// How much the characters move. "auto" follows the device's reduce-motion setting; the host's
// Animations button (and the phone's lobby toggle) switch between auto and off, remembered per
// browser. Speed, intensity and particles are for the dev playground.

export type MotionMode = 'auto' | 'full' | 'reduced' | 'off';
export type MotionLevel = 'full' | 'reduced' | 'off';

export interface MotionSettings {
  mode: MotionMode;
  /** Playback rate of every animation, 0.25-2. */
  speed: number;
  /** Scales how far characters move and how many particles they throw, 0.3-1.6. */
  intensity: number;
  particles: boolean;
  /** What actually plays, after resolving "auto" against the device setting. */
  level: MotionLevel;
}

const MODE_KEY = 'popquiz.motion';
const MODES: readonly MotionMode[] = ['auto', 'full', 'reduced', 'off'];

const reduceQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
let systemReduced = reduceQuery?.matches ?? false;
const listeners = new Set<() => void>();

function readMode(): MotionMode {
  try {
    const saved = localStorage.getItem(MODE_KEY) as MotionMode | null;
    return saved && MODES.includes(saved) ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

function resolve(mode: MotionMode): MotionLevel {
  if (mode === 'auto') return systemReduced ? 'reduced' : 'full';
  return mode;
}

let settings: MotionSettings = withLevel({ mode: readMode(), speed: 1, intensity: 1, particles: true });

function withLevel(s: Omit<MotionSettings, 'level'>): MotionSettings {
  return { ...s, level: resolve(s.mode) };
}

function notify() {
  listeners.forEach((listener) => listener());
}

reduceQuery?.addEventListener('change', (e) => {
  systemReduced = e.matches;
  settings = withLevel(settings);
  notify();
});

/** The current settings. A new object after every change, so React can subscribe to it. */
export const getSettings = () => settings;
export const motionLevel = () => settings.level;

export function updateSettings(patch: Partial<Omit<MotionSettings, 'level'>>, { remember = false } = {}) {
  settings = withLevel({ ...settings, ...patch });
  if (remember) {
    try {
      localStorage.setItem(MODE_KEY, settings.mode);
    } catch {}
  }
  notify();
}

export function subscribeSettings(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether characters animate at all (reduced motion still counts as on). */
export const animationsOn = () => settings.level !== 'off';

/** Turns character animations off, or back on (following the device's reduce-motion setting). */
export function toggleAnimations() {
  updateSettings({ mode: settings.mode === 'off' ? 'auto' : 'off' }, { remember: true });
}
