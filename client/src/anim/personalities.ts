import type { Shape } from './fx/shapes.ts';

// How each character moves. Characters are looked up by the ids in lib/characters.js; ones without
// an entry here (new pictures) get DEFAULT and the shared routines.

export type IdleStyle = 'breathe' | 'float' | 'sway' | 'bounce' | 'waddle' | 'rock' | 'lazy' | 'jitter' | 'sleepy';

/** Groups of interchangeable routines (see ROUTINES in reactions.ts). */
export type Repertoire = 'celebrate' | 'dance' | 'setback' | 'hover' | 'flourish';

export interface Personality {
  /** How big their moves are: jump heights, travel. 1 is typical. */
  energy: number;
  /** How quick their moves are. Above 1 is snappier. */
  tempo: number;
  /** How much they squash and stretch. Soft, heavy characters squish more. */
  squish: number;
  /** How springy landings are, 0 (thud) to 1 (boing). */
  spring: number;
  /** 0 falls like a stone, 1 drifts down like a cloud. */
  float: number;
  /** How much they shake when nervous or worked up, 0-1. */
  jitter: number;
  idle: IdleStyle;
  /** Color of the glow behind them during streaks. */
  aura: string;
  /** Their signature particles, thrown in most celebrations. */
  fx: Shape[];
  colors: string[];
  /** Routines they favor, picked more often than the shared ones. */
  moves: Partial<Record<Repertoire, string[]>>;
  /** Some characters skip the shared routines for a group and only do their own. */
  only?: Repertoire[];
}

export const DEFAULT: Personality = {
  energy: 1,
  tempo: 1,
  squish: 1,
  spring: 0.5,
  float: 0,
  jitter: 0.3,
  idle: 'breathe',
  aura: '#ffd84a',
  fx: ['star', 'sparkle'],
  colors: ['#ffc93c', '#ff8cc0', '#78a6e6', '#fffaf2'],
  moves: {},
};

const define = (p: Partial<Personality>): Personality => ({ ...DEFAULT, ...p });

export const PERSONALITIES: Record<string, Personality> = {
  'acorn-fox': define({
    energy: 1.12,
    tempo: 1.1,
    spring: 0.7,
    idle: 'bounce',
    fx: ['star', 'sparkle'],
    colors: ['#f4a28c', '#7ddec8', '#fff6ea', '#c47a3a'],
  }),
  'star-bear': define({
    energy: 0.88,
    tempo: 0.9,
    float: 0.45,
    idle: 'float',
    fx: ['star', 'sparkle'],
    colors: ['#d7c4f5', '#f2e38a', '#9ec0f5', '#ffb3c7'],
  }),
  'raincoat-frog': define({
    energy: 0.95,
    spring: 0.85,
    squish: 1.15,
    idle: 'bounce',
    fx: ['drop', 'flower'],
    colors: ['#9ee6c8', '#ffe07a', '#f7a8b8', '#7dcc6a'],
  }),
  raccoon: define({
    energy: 1.02,
    idle: 'sway',
    fx: ['star', 'sparkle'],
    colors: ['#6d6470', '#8fd0c4', '#fff3ea', '#f4b4c4'],
  }),
  'diver-penguin': define({
    energy: 0.92,
    tempo: 0.95,
    idle: 'waddle',
    fx: ['bubble'],
    colors: ['#7ec8f0', '#fff6ea', '#f7b4c4', '#f2d56b'],
  }),
  cinnamon: define({
    energy: 1.08,
    tempo: 1.05,
    spring: 0.65,
    idle: 'bounce',
    fx: ['heart', 'sparkle'],
    colors: ['#e7b48a', '#f3d2b0', '#8fce78', '#c46b8a'],
  }),
  chick: define({
    energy: 1.05,
    tempo: 1.15,
    jitter: 0.45,
    idle: 'jitter',
    fx: ['star', 'note'],
    colors: ['#ffe14a', '#f7b4c4', '#7ddec8', '#f08a3c'],
  }),
  axolotl: define({
    energy: 0.86,
    float: 0.55,
    spring: 0.4,
    idle: 'float',
    fx: ['heart', 'flower'],
    colors: ['#f7b4d0', '#9ee6c8', '#fff0f4', '#e89ad4'],
  }),
  sprout: define({
    energy: 1.16,
    tempo: 1.08,
    spring: 0.75,
    idle: 'bounce',
    fx: ['flower', 'sparkle'],
    colors: ['#ffe14a', '#8fd46a', '#f48aa8', '#b7e3f7'],
  }),
  pudding: define({
    energy: 0.84,
    tempo: 0.88,
    squish: 1.25,
    idle: 'waddle',
    fx: ['drop', 'heart'],
    colors: ['#f0c36a', '#c4843c', '#fff6ea', '#e23b3b'],
  }),
  pea: define({
    energy: 0.78,
    tempo: 0.85,
    squish: 1.1,
    idle: 'rock',
    fx: ['flower'],
    colors: ['#8fd9b0', '#b7e86a', '#fff6ea', '#6dbf7a'],
  }),
  marshmallow: define({
    energy: 0.74,
    tempo: 0.8,
    float: 0.65,
    spring: 0.35,
    idle: 'float',
    fx: ['heart', 'sparkle'],
    colors: ['#fffaf2', '#f48ab0', '#f7c4d4', '#9fd4f0'],
  }),
  jellyfish: define({
    energy: 0.8,
    tempo: 0.75,
    float: 0.85,
    spring: 0.3,
    idle: 'float',
    fx: ['sparkle', 'star'],
    colors: ['#9ee7f5', '#fff6ea', '#f7b4c4', '#f2e38a'],
  }),
  'tart-cat': define({
    energy: 0.9,
    squish: 1.15,
    idle: 'sway',
    fx: ['heart'],
    colors: ['#fff3ea', '#e23b4a', '#f2c36a', '#7dcc6a'],
  }),
  bat: define({
    energy: 1.18,
    tempo: 1.2,
    jitter: 0.5,
    idle: 'jitter',
    fx: ['star', 'sparkle'],
    colors: ['#c9b0f0', '#f48ab0', '#fff6ea', '#e23b3b'],
  }),
  clover: define({
    energy: 1.0,
    tempo: 1.02,
    spring: 0.6,
    idle: 'bounce',
    fx: ['flower', 'sparkle'],
    colors: ['#9ee6c8', '#7dcc6a', '#fff6ea', '#e7b48a'],
  }),
};

export const personalityOf = (id: string): Personality => PERSONALITIES[id] ?? DEFAULT;
