import { PALETTES, type Shape } from './fx/shapes.ts';
import * as fx from './fx/layer.ts';
import {
  bob,
  crouch,
  dropIn,
  dur,
  emit,
  floatUp,
  gallop,
  glow,
  hops,
  jump,
  land,
  lean,
  mark,
  pop,
  recover,
  shake,
  sideStep,
  slump,
  springBack,
  squashTo,
  sway,
  tilt,
  twirl,
  twist,
  waddle,
  wiggle,
  wobble,
  type Ctx,
} from './moves.ts';
import type { Personality, Repertoire } from './personalities.ts';
import { SETBACKS } from './priority.ts';
import { chance, pickFresh, rand, sign } from './random.ts';
import type { Anchor, ReactionName } from './types.ts';

// Routines are the little performances characters choose between: a triple bounce, a frog leap, a
// lazy roll. Reactions map each game event to routines and effects, with the character's
// personality deciding which routines it picks and how it performs them.

type Routine = (c: Ctx) => void;

// ---------- Effects, aimed from the character ----------

const FULL_CIRCLE = (c: Ctx) => c.arc[0] <= -180 && c.arc[1] >= 180;

interface SprayOptions {
  anchor?: Anchor;
  count?: number;
  shapes?: readonly Shape[];
  colors?: readonly string[];
  arc?: readonly [number, number];
  reach?: readonly [number, number];
  gravity?: number;
}

/** Signature particles bursting out of the character at time `t`. */
function sparkle(c: Ctx, t: number, o: SprayOptions = {}) {
  emit(c, t, () =>
    fx.burst(c.point(o.anchor ?? 'center'), {
      shapes: o.shapes ?? c.p.fx,
      colors: o.colors ?? c.colors,
      count: Math.round((o.count ?? 10) * c.density),
      // cramped spots (the player list) keep their own directions, away from the question
      arc: FULL_CIRCLE(c) ? (o.arc ?? c.arc) : c.arc,
      reach: o.reach,
      gravity: o.gravity,
    }),
  );
}

/** Particles floating up from the character at time `t`. */
function rising(c: Ctx, t: number, o: SprayOptions = {}) {
  emit(c, t, () =>
    fx.rise(c.point(o.anchor ?? 'head'), {
      shapes: o.shapes ?? c.p.fx,
      colors: o.colors ?? c.colors,
      count: Math.round((o.count ?? 5) * c.density),
      reach: o.reach,
    }),
  );
}

// Idle flourishes run with no particles at all (density 0), so these check before throwing any
const thud = (c: Ctx, color?: string) => () => c.density > 0 && fx.impact(c.point('feet'), color ?? c.contrast);
const ring = (c: Ctx, color: string, anchor: Anchor = 'center') => () => c.density > 0 && fx.ring(c.point(anchor), color);
// Dust from the feet toward `dir`: one puff, or a spray of `count` when there are few enough to afford it
const kick = (c: Ctx, dir: 1 | -1, count = 1) => () => c.density > 0 && fx.dust(c.point('feet'), { dir, count: c.density > 0.4 ? count : 1 });

// ---------- Routines ----------

export const ROUTINES: Record<string, Routine> = {
  // Shared celebrations
  tripleBounce(c) {
    const t = c.cursor;
    hops(c, [30, 22, 14]);
    sparkle(c, t + dur(c, 0.3), { count: 8 });
  },
  jumpSpin(c) {
    const t = c.cursor;
    jump(c, { height: 48, spins: sign(), hang: 0.05 });
    sparkle(c, t + dur(c, 0.45), { count: 10 });
  },
  flipJump(c) {
    const t = c.cursor;
    jump(c, { height: 62, spins: -sign(), hang: 0.04, impact: 1.3, onLand: thud(c) });
    sparkle(c, t + dur(c, 0.5), { count: 10 });
  },
  sideStep(c) {
    const t = c.cursor;
    sideStep(c, { count: 4 });
    rising(c, t + 0.2, { shapes: ['note', ...c.p.fx], count: 4 });
  },
  wiggle(c) {
    jump(c, { height: 14, prep: 0.5 });
    const t = wiggle(c, { angle: 13, count: 6, beat: 0.1 });
    sparkle(c, t - 0.3, { count: 6, anchor: 'head' });
  },
  squashLeap(c) {
    const t = crouch(c, 1.7, 0.26);
    jump(c, { height: 64, prep: 0, at: t, impact: 1.4 });
    sparkle(c, t + dur(c, 0.4), { count: 12 });
  },
  burst(c) {
    const t = c.cursor;
    crouch(c, 1, 0.12);
    pop(c, { scale: 1.25 });
    sparkle(c, t + 0.14, { count: 16, reach: [0.9, 1.6] });
    emit(c, t + 0.14, ring(c, c.colors[0]));
  },
  heartBurst(c) {
    const t = c.cursor;
    crouch(c, 1, 0.12);
    pop(c, { scale: 1.2 });
    sparkle(c, t + 0.14, { shapes: ['heart'], count: 14, reach: [0.9, 1.5] });
  },
  dramaticLanding(c) {
    const t = c.cursor;
    jump(c, { height: 76, hang: 0.18, impact: 1.7, onLand: thud(c) });
    sparkle(c, t + dur(c, 0.55), { count: 8 });
  },
  excitedFloat(c) {
    const t = c.cursor;
    floatUp(c, { height: 24, length: 0.8, hold: 0.3 });
    rising(c, t + 0.2, { count: 6 });
  },

  // Personality celebrations
  twirl(c) {
    const t = c.cursor;
    twirl(c, { turns: 2, length: 0.42 });
    rising(c, t + 0.3, { count: 5 });
  },
  shyBounce(c) {
    const t = tilt(c, -8, { hold: 0.15, back: false });
    hops(c, [13, 10], t);
    tilt(c, 0, { length: 0.3, hold: 0 });
    sparkle(c, t + 0.1, { count: 6, anchor: 'head' });
  },
  happySway(c) {
    const t = c.cursor;
    sway(c, { angle: 9, count: 4, beat: 0.32 });
    floatUp(c, { height: 8, length: 0.6, hold: 0, lean: false, at: t + 0.2 });
    rising(c, t + 0.1, { count: 5 });
  },
  cloudJump(c) {
    const t = c.cursor;
    emit(c, t + 0.12, () => fx.burst(c.point('feet'), { shapes: ['cloud'], colors: ['#ffffff'], count: Math.round(5 * c.density), arc: [-170, -10], reach: [0.4, 0.8], gravity: -0.1 }));
    jump(c, { height: 72, hang: 0.25 });
    sparkle(c, t + dur(c, 0.7), { count: 8 });
  },
  dramaticSpin(c) {
    let t = crouch(c, 1.2, 0.14);
    springBack(c, t);
    t = twirl(c, { turns: 2, length: 0.3, lift: 14, at: t });
    shake(c, { amount: 4, count: 6, at: t });
    tilt(c, 12, { hold: 0.35, at: t + 0.3 });
    sparkle(c, t, { count: 10 });
    emit(c, t, () => c.density > 0 && fx.bolts(c.point('center'), { colors: c.colors, count: 2 }));
  },
  shakeItOff(c) {
    const t = shake(c, { amount: 7, count: 12, beat: 0.04 });
    jump(c, { height: 22, prep: 0.5, at: t });
    sparkle(c, t, { count: 8, anchor: 'head' });
  },
  pounce(c) {
    const dir = sign();
    let t = crouch(c, 1.4, 0.2);
    t = shake(c, { amount: 2, count: 4, beat: 0.05, at: t });
    t = jump(c, { height: 24, travel: 22 * dir, prep: 0, at: t });
    jump(c, { height: 12, travel: -22 * dir, prep: 0.4, at: t });
    sparkle(c, t, { count: 6, anchor: 'feet' });
  },
  quickHops(c) {
    const t = c.cursor;
    hops(c, [16, 20, 16, 22]);
    sparkle(c, t + 0.6, { count: 6 });
  },
  curiousTilt(c) {
    let t = tilt(c, 14, { hold: 0.22, back: false });
    t = tilt(c, -14, { length: 0.22, hold: 0.22, at: t });
    jump(c, { height: 14, prep: 0.5, at: t });
  },
  starTrail(c) {
    const t = c.cursor;
    floatUp(c, { height: 26, length: 0.8, hold: 0.3 });
    for (let i = 0; i < 3; i++) rising(c, t + i * 0.25, { shapes: ['star'], count: 2 });
  },
  twinSway(c) {
    const t = c.cursor;
    sway(c, { angle: 7, count: 6, beat: 0.28 });
    floatUp(c, { height: 10, length: 0.8, hold: 0, lean: false, at: t });
    rising(c, t + 0.2, { shapes: ['star', 'sparkle'], count: 6 });
  },
  squishBounce(c) {
    let t = crouch(c, 1.8, 0.3);
    t = jump(c, { height: 24, prep: 0, impact: 1.8, at: t });
    t = crouch(c, 1.2, 0.18, t);
    jump(c, { height: 18, prep: 0, impact: 1.6, at: t });
    sparkle(c, t, { count: 8 });
  },
  slowWiggle(c) {
    const t = c.cursor;
    wiggle(c, { angle: 8, count: 6, beat: 0.22 });
    rising(c, t + 0.3, { count: 4 });
  },
  smugLean(c) {
    const t = c.cursor;
    lean(c, { angle: -12, hold: 0.7 });
    bob(c, { count: 1, beat: 0.3, at: t + dur(c, 0.3) + 0.1 }); // a knowing nod once leaning back
    sparkle(c, t + dur(c, 0.3), { count: 5, anchor: 'head' });
  },
  waddleDance(c) {
    const t = c.cursor;
    waddle(c, { count: 6, beat: 0.18, travel: 6 });
    rising(c, t + 0.2, { shapes: ['note'], count: 4 });
  },
  twist(c) {
    const t = c.cursor;
    twist(c, { count: 4 });
    rising(c, t + 0.1, { shapes: ['note', ...c.p.fx], count: 4 });
  },
  frogLeap(c) {
    const t = crouch(c, 2, 0.28);
    jump(c, { height: 88, prep: 0, impact: 1.9, at: t, onLand: thud(c) });
    sparkle(c, t + dur(c, 0.5), { count: 8 });
  },
  lazyRoll(c) {
    const { move, turn } = c.rig;
    const t = c.cursor;
    const L = dur(c, 0.5);
    const dir = sign();
    c.tl
      .to(turn, { rotation: 18 * dir * c.zest, duration: L, ease: 'sine.inOut' }, t)
      .to(move, { xPercent: 10 * dir * c.amp, duration: L, ease: 'sine.inOut' }, t)
      .to(turn, { rotation: -10 * dir * c.zest, duration: L * 1.4, ease: 'sine.inOut' }, t + L)
      .to(move, { xPercent: -4 * dir * c.amp, duration: L * 1.4, ease: 'sine.inOut' }, t + L)
      .to(turn, { rotation: 0, duration: L, ease: 'sine.out' }, t + L * 2.4)
      .to(move, { xPercent: 0, duration: L, ease: 'sine.out' }, t + L * 2.4);
    mark(c, t + L * 3.4);
    sparkle(c, t + L, { count: 3 });
  },
  lazyFlop(c) {
    const t = jump(c, { height: 8, prep: 0.3, impact: 2.2 });
    squashTo(c, 1.12, 0.84, dur(c, 0.3), 'power2.out', t);
    springBack(c, t + dur(c, 0.5), 0.8);
    sparkle(c, t, { count: 3 });
  },
  awkwardDance(c) {
    let t = wiggle(c, { angle: 14, count: 3, beat: 0.13 });
    t = jump(c, { height: 12, prep: 0.3, at: t + 0.08 });
    t = shake(c, { amount: 3, count: 4, at: t });
    wobble(c, { count: 4, at: t });
    rising(c, t, { shapes: ['bubble'], count: 4 });
  },
  wobble(c) {
    const t = c.cursor;
    wobble(c, { count: 7, amount: 0.12 });
    rising(c, t + 0.1, { count: 4 });
  },
  duckBob(c) {
    const t = c.cursor;
    bob(c, { count: 6, beat: 0.2 });
    rising(c, t + 0.2, { shapes: ['note'], count: 4 });
  },
  dreamyFloat(c) {
    const t = c.cursor;
    floatUp(c, { height: 20, length: 1.1, hold: 0.4 });
    rising(c, t + 0.2, { shapes: ['zzz', 'star'], count: 4 });
  },
  softBounce(c) {
    const t = c.cursor;
    hops(c, [12, 10, 8]);
    rising(c, t + 0.3, { count: 4 });
  },
  rockOut(c) {
    sway(c, { angle: 7, count: 4, beat: 0.42 });
  },

  // Shared dances
  bob(c) {
    const t = c.cursor;
    bob(c, { count: 6, beat: 0.22 });
    rising(c, t + 0.2, { shapes: ['note'], count: 3 });
  },

  // Setbacks: a miss should look a bit sad, then shrug it off. Never humiliating.
  slump(c) {
    let t = slump(c, { depth: 1, length: 0.5 });
    emit(c, t, () => fx.sigh(c.point('head')));
    t = wobble(c, { count: 3, amount: 0.05, at: t + 0.35 });
    recover(c, { at: t + 0.2 });
  },
  droop(c) {
    const start = c.cursor;
    const t = squashTo(c, 1.1, 0.84, dur(c, 0.6), 'power2.out');
    tilt(c, 10 * sign(), { length: 0.5, hold: 0.5, back: false, at: start });
    emit(c, t, () => fx.sigh(c.point('head')));
    recover(c, { at: t + 0.6 });
  },
  grumpyShake(c) {
    let t = shake(c, { amount: 6, count: 8, beat: 0.04 });
    t = slump(c, { depth: 0.8, length: 0.35, at: t });
    recover(c, { at: t + 0.5 });
  },
  dramaticSlump(c) {
    let t = slump(c, { depth: 1.6, length: 0.55, lean: 14 });
    emit(c, t, () => fx.sigh(c.point('head')));
    t = wobble(c, { count: 3, amount: 0.04, at: t + 0.5 });
    recover(c, { at: t });
  },
  shrug(c) {
    const t = jump(c, { height: 9, prep: 0.3 });
    lean(c, { angle: 9, hold: 0.5, at: t });
    emit(c, t + 0.3, () => fx.sigh(c.point('head')));
  },
  meltdown(c) {
    const t = squashTo(c, 1.16, 0.72, dur(c, 0.9), 'power1.out');
    emit(c, t - 0.4, () => fx.sigh(c.point('head')));
    c.tl.to(c.rig.squash, { scaleX: 1, scaleY: 1, duration: dur(c, 1), ease: 'sine.inOut' }, t + 0.8);
    mark(c, t + 0.8 + dur(c, 1));
  },

  // Hovers
  tilt(c) {
    tilt(c, 11 * sign(), { hold: 0.12 });
  },
  excitedWiggle(c) {
    wiggle(c, { angle: 9, count: 4, beat: 0.08 });
  },
  shyTilt(c) {
    const start = c.cursor;
    const t = tilt(c, -10, { length: 0.35, hold: 0.3 });
    squashTo(c, 0.96, 0.96, 0.3, 'sine.inOut', start); // shrinking a little, shyly
    squashTo(c, 1, 1, 0.3, 'sine.inOut', t - 0.3);
  },
  lazyTilt(c) {
    tilt(c, 5, { length: 0.6, hold: 0.4 });
  },

  // Flourishes: small things to do now and then while idling (played smaller, see actor.ts)
  hop(c) {
    jump(c, { height: 16, prep: 0.6 });
  },
  sway(c) {
    sway(c, { angle: 7, count: 2, beat: 0.45 });
  },
  floatUp(c) {
    floatUp(c, { height: 14, length: 1, hold: 0.3 });
  },
  shake(c) {
    shake(c, { amount: 4, count: 6 });
  },
  squish(c) {
    const t = crouch(c, 1.2, 0.25);
    springBack(c, t + 0.1, 0.7);
  },
  lean(c) {
    lean(c, { angle: -9, hold: 0.8 });
  },
  waddle(c) {
    waddle(c, { count: 4, beat: 0.2 });
  },
  frogHop(c) {
    const t = crouch(c, 1.3, 0.18);
    jump(c, { height: 36, prep: 0, at: t });
  },
  rock(c) {
    sway(c, { angle: 5, count: 2, beat: 0.5 });
  },
};

// Routines every character may pick from, alongside their own (personalities.ts `moves`).
const SHARED: Record<Repertoire, string[]> = {
  celebrate: ['tripleBounce', 'jumpSpin', 'sideStep', 'wiggle', 'squashLeap', 'burst', 'dramaticLanding', 'excitedFloat'],
  dance: ['sideStep', 'twist', 'bob', 'wiggle'],
  setback: ['slump', 'droop'],
  hover: ['tilt', 'excitedWiggle'],
  flourish: ['hop', 'tilt', 'wiggle'],
};

/** Every routine a character might pick for a repertoire: its own ones twice as likely as the shared. */
export function repertoire(p: Personality, group: Repertoire): string[] {
  const own = p.moves[group] ?? [];
  if (p.only?.includes(group) && own.length) return own;
  return [...own, ...own, ...SHARED[group]];
}

/** Picks a routine, avoiding the one this character did last for the same repertoire. */
export function choose(p: Personality, group: Repertoire, last?: string) {
  return pickFresh(repertoire(p, group), last);
}

// ---------- Reactions to game events ----------

export interface ReactionOptions {
  level?: number;
  fastest?: boolean;
  points?: number;
  /** Picks a routine from a repertoire, with variety across calls. */
  pick(group: Repertoire): string;
}

type Reaction = (c: Ctx, o: ReactionOptions) => void;

const run = (c: Ctx, name: string) => ROUTINES[name](c);

// The opening's riders (host/Opening.jsx) gallop in from a screen's width to the left, all at the same
// pace so the line never bunches up, and skid to a stop; later they leap, wind up and dash off to the
// right. The same lengths whoever's riding, since anim/cues.ts times the opening to them.
const GALLOP = 0.85;
const SKID = 0.35;
const WIND_UP = 0.35;
const DASH = 0.45;
const screenWidth = () => document.documentElement.clientWidth;

function floatPoints(c: Ctx, o: ReactionOptions, t = 0.05) {
  if (o.points) emit(c, t, () => fx.score(c.point('head'), `+${o.points!.toLocaleString()}`));
}

function lightning(c: Ctx, t: number) {
  emit(c, t, () => fx.speedLines(c.point('center'), { color: c.contrast, count: 7, dir: sign() as 1 | -1 }));
  emit(c, t + 0.12, () => fx.bolts(c.point('center'), { colors: ['#ffe14d', '#fff3a0'], count: 3 }));
}

export const REACTIONS: Record<ReactionName, Reaction> = {
  join(c) {
    dropIn(c, { height: 115, onLand: thud(c) });
    const t = jump(c, { height: 22, prep: 0.6 });
    sparkle(c, t - 0.35, { count: 9 });
  },
  select(c) {
    const t = c.cursor;
    pop(c, { scale: 1.28 });
    twirl(c, { turns: 1, length: 0.5, lift: 10, at: t + 0.05 });
    sparkle(c, t + 0.1, { shapes: ['sparkle', ...c.p.fx], count: 12 });
    emit(c, t + 0.1, ring(c, c.colors[0]));
  },
  hover(c, o) {
    run(c, o.pick('hover'));
  },
  gameStart(c) {
    let t = crouch(c, 1.6, 0.35);
    const k = Math.min(0.3, 0.22 * c.p.squish);
    t = squashTo(c, 1 + k * 0.8, 1 - k, 0.15, 'none', t); // sinking a little deeper, about to spring
    jump(c, { height: 58, prep: 0, at: t, spins: chance(0.3) ? sign() : 0, onLand: thud(c) });
    sparkle(c, t + dur(c, 0.45), { count: 8 });
  },
  rideIn(c) {
    const { root, turn, squash } = c.rig;
    const away = screenWidth();
    // Steady until the last stretch, then sliding to a stop: the slide starts at the gallop's speed
    const slide = (away * SKID) / (2 * GALLOP + SKID);
    c.tl
      .fromTo(root, { x: -away }, { x: -slide, duration: GALLOP, ease: 'none', immediateRender: true }, 0)
      .to(root, { x: 0, duration: SKID, ease: 'power1.out' }, GALLOP);
    gallop(c, { length: GALLOP, onStep: kick(c, -1) });
    // The skid: leaning back and digging in, spraying dust ahead
    const k = Math.min(0.3, 0.14 * c.p.squish);
    c.tl
      .to(turn, { rotation: -16 * c.zest, duration: 0.12, ease: 'back.out(2)' }, GALLOP)
      .to(squash, { scaleX: 1 + k * 0.8, scaleY: 1 - k, duration: 0.1, ease: 'power2.out' }, GALLOP);
    for (const at of [0, 0.1, 0.2]) emit(c, GALLOP + at, kick(c, 1, 2));
    // Stopped: carried forward over their feet, then wobbling upright
    const stop = GALLOP + SKID;
    c.tl
      .to(turn, { rotation: 9 * c.zest, duration: 0.1, ease: 'power2.out' }, stop)
      .to(turn, { rotation: 0, duration: 0.6, ease: 'elastic.out(1.1, 0.45)' }, stop + 0.1);
    springBack(c, stop);
  },
  rideOff(c) {
    const { root, move, turn, squash } = c.rig;
    // Gathering itself, then springing up half a second in (as "Let's ride!" stamps on) and landing
    // in time to dash, however floaty: everyone's off together
    const k = Math.min(0.3, 0.22 * c.p.squish);
    squashTo(c, 1 + k * 0.6, 1 - k * 0.75, 0.35, 'power2.out', 0);
    squashTo(c, 1 + k * 0.8, 1 - k, 0.15, 'none', 0.35);
    jump(c, { height: 52, prep: 0, at: 0.5, air: 0.6, spins: chance(0.3) ? sign() : 0, onLand: thud(c) });
    sparkle(c, 0.8, { count: 8 });
    // Winding up: leaning back with its feet a blur, kicking up dust
    const wind = 1.2;
    c.tl.to(turn, { rotation: -13 * c.zest, duration: 0.12, ease: 'back.out(2)' }, wind);
    for (let i = 0; i < 6; i++) c.tl.to(move, { yPercent: i % 2 ? 0 : -4 * c.amp, duration: 0.055, ease: 'sine.inOut' }, wind + i * 0.058);
    for (const at of [0.04, 0.16, 0.28]) emit(c, wind + at, kick(c, -1));
    // And off: leaning in, stretched by the speed, leaving a cloud of dust hanging where it stood
    const go = wind + WIND_UP;
    c.tl
      .to(turn, { rotation: 15 * c.zest, duration: 0.1, ease: 'power2.out' }, go)
      .to(squash, { scaleX: 1.2, scaleY: 0.86, duration: 0.12, ease: 'power2.out' }, go)
      .to(root, { x: screenWidth(), duration: DASH, ease: 'power2.in' }, go);
    const some = (n: number) => Math.max(2, Math.round(n * c.density));
    emit(c, go, () => c.density > 0 && fx.poof(c.point('feet'), { dir: 1, count: some(6) }));
    emit(c, go + 0.05, () => c.density > 0 && fx.speedLines(c.point('center'), { color: c.contrast, count: some(5), dir: 1 }));
    mark(c, go + DASH);
  },
  newQuestion(c) {
    const from = rand(10, 18) * sign() * c.amp;
    const t = c.cursor;
    c.tl.fromTo(c.rig.move, { xPercent: from }, { xPercent: 0, duration: dur(c, 0.45), ease: 'back.out(2)', immediateRender: true }, t);
    c.tl.fromTo(c.rig.turn, { rotation: Math.sign(from) * -8 * c.zest }, { rotation: 0, duration: dur(c, 0.55), ease: 'elastic.out(1, 0.5)', immediateRender: true }, t);
    jump(c, { height: 12, prep: 0, at: t + dur(c, 0.3) });
  },
  answerPick(c) {
    const t = crouch(c, 0.7, 0.07);
    springBack(c, t, 0.4);
    tilt(c, 4 * sign(), { length: 0.08, hold: 0.04, at: 0 });
  },
  answerSubmit(c) {
    let t = jump(c, { height: 18, prep: 0.6 });
    t = crouch(c, 0.6, 0.3, t);
    springBack(c, t + 0.35, 0.5);
  },
  timeLow(c, o) {
    const level = Math.min(3, Math.max(1, o.level ?? 1));
    const t = shake(c, { amount: 2 + level * 1.5, count: 4 + level * 3, beat: 0.05 - level * 0.006 });
    if (level >= 2) tilt(c, 6 * sign(), { length: 0.12, hold: 0.15, at: 0 });
    if (level === 3) crouch(c, 0.6, 0.1, 0);
    emit(c, 0, () => fx.sweat(c.point('head'), level));
    if (level === 3) springBack(c, t);
  },
  timeUp(c) {
    let t = jump(c, { height: 30, prep: 0, hang: 0.12 });
    emit(c, 0.02, () => fx.impact(c.point('head'), c.contrast));
    t = slump(c, { depth: 1, length: 0.45, at: t - 0.1 });
    emit(c, t, () => fx.sigh(c.point('head')));
    recover(c, { at: t + 0.6 });
  },
  correct(c, o) {
    floatPoints(c, o);
    run(c, o.pick('celebrate'));
  },
  incorrect(c, o) {
    run(c, o.pick('setback'));
  },
  voted(c) {
    const t = c.cursor;
    bob(c, { count: 3, beat: 0.24 });
    rising(c, t + 0.1, { shapes: ['note'], count: 3 });
  },
  fastest(c, o) {
    floatPoints(c, o);
    lightning(c, 0);
    let t = crouch(c, 1.3, 0.14);
    t = jump(c, { height: 66, prep: 0, at: t, twirls: 2, impact: 1.5, onLand: thud(c) });
    sparkle(c, dur(c, 0.5), { count: 16, reach: [0.9, 1.7], shapes: ['star', 'sparkle', ...c.p.fx] });
    emit(c, dur(c, 0.5), ring(c, '#ffe14d'));
  },
  streak2(c, o) {
    floatPoints(c, o);
    if (o.fastest) lightning(c, 0);
    // A double jump: a second kick in mid-air takes them higher
    const { move, squash } = c.rig;
    const sq = c.p.squish;
    const t = crouch(c, 1.1, 0.12);
    const h1 = 30 * c.amp * c.p.energy;
    const h2 = 58 * c.amp * c.p.energy;
    const a = dur(c, 0.26);
    c.tl
      .to(move, { yPercent: -h1, duration: a, ease: 'power2.out' }, t)
      .to(squash, { scaleY: 1 + 0.12 * sq, scaleX: 1 - 0.08 * sq, duration: a * 0.5, ease: 'power2.out' }, t)
      .to(squash, { scaleY: 1 - 0.1 * sq, scaleX: 1 + 0.08 * sq, duration: 0.08, ease: 'power2.out' }, t + a)
      .to(move, { yPercent: -h2, duration: a, ease: 'power2.out' }, t + a + 0.04)
      .to(squash, { scaleY: 1 + 0.12 * sq, scaleX: 1 - 0.08 * sq, duration: a * 0.5, ease: 'power2.out' }, t + a + 0.08)
      .to(squash, { scaleY: 1, scaleX: 1, duration: a * 0.5, ease: 'sine.inOut' }, t + a * 1.5 + 0.08)
      .to(move, { yPercent: 0, duration: a * 1.3, ease: 'power2.in' }, t + a * 2 + 0.08);
    emit(c, t + a, ring(c, '#fffaf2', 'feet'));
    sparkle(c, t + a * 2, { count: 12, shapes: ['sparkle', 'star'] });
    land(c, t + a * 3.3 + 0.08);
  },
  streak3(c, o) {
    floatPoints(c, o);
    if (o.fastest) lightning(c, 0);
    glow(c, c.p.aura, { hold: 2, at: 0 });
    const t = c.cursor;
    run(c, o.pick('dance'));
    jump(c, { height: 40, prep: 0.6, twirls: 1 });
    rising(c, t + 0.3, { shapes: ['sparkle', ...c.p.fx], count: 6 });
    sparkle(c, c.cursor - 0.4, { count: 10 });
  },
  streak5(c, o) {
    floatPoints(c, o);
    if (o.fastest) lightning(c, 0.5);
    glow(c, c.p.aura, { hold: 2.8, at: 0 });
    let t = crouch(c, 1.6, 0.3);
    t = shake(c, { amount: 3, count: 8, beat: 0.04, at: t }); // powering up
    emit(c, 0.1, () => fx.orbit(c.point('center'), { shapes: ['sparkle', ...c.p.fx], colors: c.colors, count: Math.round(8 * c.density) }));
    t = jump(c, { height: 84, prep: 0, at: t, twirls: 2, hang: 0.12, impact: 1.6, onLand: thud(c) });
    emit(c, t - 0.75, () => fx.confetti({ from: c.point('center'), colors: [...c.colors, ...PALETTES.party], count: Math.round(30 * c.density) }));
    sparkle(c, t - 0.75, { count: 14, reach: [1, 1.8] });
    run(c, o.pick('dance'));
  },
  streakLost(c) {
    // Like a balloon letting out a little air, then bouncing back
    let t = squashTo(c, 1.14, 0.8, dur(c, 0.45), 'power2.out');
    c.tl.to(c.rig.move, { yPercent: 4 * c.amp, duration: dur(c, 0.45), ease: 'power2.out' }, 0);
    emit(c, 0.2, () => fx.sigh(c.point('head')));
    t = wobble(c, { count: 3, amount: 0.04, at: t + 0.2 });
    recover(c, { at: t });
  },
  rankUp(c) {
    const t = c.cursor;
    hops(c, [26, 18]);
    rising(c, t + 0.15, { shapes: ['star'], colors: PALETTES.gold, count: 6, reach: [1, 1.6] });
  },
  rankDown(c) {
    const t = c.cursor;
    c.tl.to(c.rig.move, { yPercent: 6 * c.amp, duration: dur(c, 0.35), ease: 'sine.out' }, t);
    wobble(c, { count: 4, amount: 0.06, at: t + 0.1 });
    c.tl.to(c.rig.move, { yPercent: 0, duration: dur(c, 0.4), ease: 'sine.inOut' }, t + 0.8);
    mark(c, t + 0.8 + dur(c, 0.4));
  },
  overtake(c) {
    let t = crouch(c, 1, 0.12);
    t = jump(c, { height: 44, prep: 0, at: t, twirls: 2 });
    sparkle(c, t - 0.4, { shapes: ['star'], colors: [...PALETTES.gold, ...c.colors], count: 12 });
    sideStep(c, { count: 2, beat: 0.22, at: t });
  },
  firstPlace(c) {
    emit(c, 0.4, () => c.crown(true)); // at the top of the jump, as the scoreboard row settles
    glow(c, '#ffd84a', { hold: 0.9, at: 0 });
    const t = jump(c, { height: 40, prep: 0.8 });
    sparkle(c, 0.3, { shapes: ['sparkle', 'star'], colors: PALETTES.gold, count: 14, anchor: 'head' });
    rising(c, t - 0.2, { shapes: ['sparkle'], colors: PALETTES.gold, count: 6 });
  },
  roundEnd(c, o) {
    run(c, o.pick('dance'));
  },
  podiumEnter(c) {
    dropIn(c, { height: 230, length: 0.42, onLand: () => thud(c)() });
    pop(c, { scale: 1.1 });
  },
  place3(c) {
    const t = c.cursor;
    hops(c, [26, 18, 26, 16]);
    for (const at of [0.3, 0.9]) sparkle(c, t + dur(c, at), { shapes: ['star', 'sparkle'], colors: PALETTES.bronze, count: 8 });
    rising(c, t + 1.4, { shapes: ['star'], colors: PALETTES.bronze, count: 5 });
  },
  place2(c) {
    const t = c.cursor;
    sideStep(c, { count: 6, beat: 0.24 });
    twist(c, { count: 4, beat: 0.22 });
    sparkle(c, t + 0.2, { shapes: ['sparkle', 'star'], colors: PALETTES.silver, count: 10 });
    rising(c, t + 1.2, { shapes: ['note', 'sparkle'], colors: PALETTES.silver, count: 6 });
  },
  place1(c, o) {
    emit(c, 0, () => c.crown(true));
    glow(c, '#ffd84a', { hold: 4.6, at: 0 });
    let t = crouch(c, 1.4, 0.25);
    t = jump(c, { height: 74, prep: 0, hang: 0.15, twirls: 2, impact: 1.5, at: t, onLand: thud(c) });
    emit(c, 0.35, () => fx.confetti({ colors: [...PALETTES.gold, ...PALETTES.party], count: 90 }));
    emit(c, 0.6, () => {
      const pt = c.point('center');
      const reach = Math.max(innerWidth * 0.28, pt.size * 2.5);
      fx.fireworks({
        colors: [...PALETTES.gold, '#ff8cc0', '#78a6e6'],
        shells: 5,
        area: { left: Math.max(40, pt.x - reach), right: Math.min(innerWidth - 40, pt.x + reach), top: innerHeight * 0.1, bottom: innerHeight * 0.4 },
      });
    });
    sparkle(c, t - 0.5, { shapes: ['star', 'sparkle'], colors: PALETTES.gold, count: 16, reach: [1, 1.8] });
    run(c, o.pick('dance'));
    t = c.cursor;
    jump(c, { height: 50, prep: 0.8, spins: sign() });
    sparkle(c, t + 0.4, { shapes: ['star'], colors: PALETTES.gold, count: 10 });
    run(c, o.pick('dance'));
  },
  finale(c, o) {
    const t = c.cursor;
    run(c, o.pick('dance'));
    rising(c, t + 0.2, { shapes: ['note', ...c.p.fx], count: 4 });
  },
};

/** The reduced-motion version: a gentle pulse in place, a glow for big moments, no travel or particles. */
export function calm(c: Ctx, name: ReactionName) {
  if (name === 'hover' || name === 'answerPick' || name === 'timeLow') return;
  const s = SETBACKS.has(name) ? 0.97 : 1.05;
  const t = c.cursor;
  c.tl.to(c.rig.squash, { scaleX: s, scaleY: s, duration: 0.25, ease: 'sine.out' }, t).to(c.rig.squash, { scaleX: 1, scaleY: 1, duration: 0.4, ease: 'sine.inOut' }, t + 0.25);
  if (name === 'join' || name === 'podiumEnter') {
    c.tl.fromTo(c.rig.move, { opacity: 0 }, { opacity: 1, duration: 0.4, ease: 'none', immediateRender: true }, t);
  }
  if (name === 'firstPlace' || name === 'place1') emit(c, t, () => c.crown(true));
  if (['fastest', 'streak3', 'streak5', 'firstPlace', 'place1', 'place2', 'place3'].includes(name)) {
    c.tl.set(c.rig.aura, { '--aura': name === 'place2' ? '#e3e7ec' : name === 'place3' ? '#eab27c' : c.p.aura }, t);
    c.tl.to(c.rig.aura, { opacity: 0.7, duration: 0.5, ease: 'sine.out' }, t).to(c.rig.aura, { opacity: 0, duration: 0.8, ease: 'sine.in' }, t + 1.5);
  }
}
