// Controlled randomness, so no two characters (or two celebrations) move exactly alike.
// Tests can swap the source for a predictable one.

let source = Math.random;

export function setRandomSource(next: () => number = Math.random) {
  source = next;
}

export const rand = (min: number, max: number) => min + source() * (max - min);
export const chance = (p: number) => source() < p;
export const sign = () => (source() < 0.5 ? -1 : 1);
/** `value` give or take `spread` (a fraction of it). */
export const vary = (value: number, spread = 0.15) => value * rand(1 - spread, 1 + spread);

export function pick<T>(list: readonly T[]): T {
  return list[Math.floor(source() * list.length)];
}

/** Picks from `list`, avoiding `last` when there's anything else to pick. */
export function pickFresh<T>(list: readonly T[], last: T | undefined): T {
  const fresh = list.length > 1 ? list.filter((item) => item !== last) : list;
  return pick(fresh);
}
