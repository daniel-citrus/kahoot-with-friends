import type { Bounds } from './types.ts';

// Where each character actually is inside its 320×320 picture, as fractions of the side, measured
// from the pictures' transparency. Squash pivots on `bottom` (the feet), crowns sit on `top`, and
// the shadow spans the feet.
const MEASURED: Record<string, Bounds> = {
  'acorn-fox': { top: 0.05, bottom: 0.97, feetLeft: 0.29, feetRight: 0.84 },
  'star-bear': { top: 0.09, bottom: 0.96, feetLeft: 0.33, feetRight: 0.61 },
  'raincoat-frog': { top: 0.02, bottom: 0.98, feetLeft: 0.28, feetRight: 0.68 },
  raccoon: { top: 0.03, bottom: 0.98, feetLeft: 0.29, feetRight: 0.82 },
  'diver-penguin': { top: 0.03, bottom: 0.98, feetLeft: 0.25, feetRight: 0.71 },
  cinnamon: { top: 0.03, bottom: 0.98, feetLeft: 0.26, feetRight: 0.71 },
  chick: { top: 0.03, bottom: 0.99, feetLeft: 0.28, feetRight: 0.63 },
  axolotl: { top: 0.08, bottom: 0.97, feetLeft: 0.28, feetRight: 0.81 },
  sprout: { top: 0.02, bottom: 0.98, feetLeft: 0.27, feetRight: 0.69 },
  pudding: { top: 0.02, bottom: 0.98, feetLeft: 0.25, feetRight: 0.71 },
  pea: { top: 0.02, bottom: 0.99, feetLeft: 0.21, feetRight: 0.75 },
  marshmallow: { top: 0.03, bottom: 0.99, feetLeft: 0.14, feetRight: 0.78 },
  jellyfish: { top: 0.07, bottom: 0.95, feetLeft: 0.13, feetRight: 0.73 },
  'tart-cat': { top: 0.03, bottom: 0.98, feetLeft: 0.24, feetRight: 0.74 },
  bat: { top: 0.02, bottom: 0.99, feetLeft: 0.23, feetRight: 0.76 },
  clover: { top: 0.01, bottom: 0.99, feetLeft: 0.27, feetRight: 0.73 },
};

/** For pictures added later without measurements: a standing character filling the square. */
export const DEFAULT_BOUNDS: Bounds = { top: 0.05, bottom: 0.95, feetLeft: 0.3, feetRight: 0.7 };

export const boundsOf = (id: string): Bounds => MEASURED[id] ?? DEFAULT_BOUNDS;
