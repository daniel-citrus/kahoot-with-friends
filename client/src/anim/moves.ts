import type { Personality } from './personalities.ts';
import type { Anchor, Bounds, Point, Rig } from './types.ts';

// The building blocks every routine is made of: crouch, jump, land, spin, sway and so on. Each
// adds tweens to the routine's timeline at an absolute time (`at`, default: the cursor, where the
// moves so far end) and returns the time it finishes, so routines can chain them exactly. Effects
// and glows scheduled for later don't move the cursor, so the next move doesn't wait for them. Distances are percentages of
// the character's own size (xPercent/yPercent), so the same move works on a phone, in the player
// list and on the podium. The pictures are flat cut-outs, so all of this moves the whole picture:
// squash and stretch pivot on the feet, tilts on the feet, spins on the middle.

export interface Ctx {
  tl: gsap.core.Timeline;
  /** Where the moves added so far end; the next move starts here unless given `at`. */
  cursor: number;
  rig: Rig;
  p: Personality;
  bounds: Bounds;
  /** Distance multiplier: how big the character is drawn, and the intensity setting. */
  amp: number;
  /** Angle multiplier: intensity only, since a tilt reads the same at any size. */
  zest: number;
  /** Particle count multiplier: size on screen, how many are celebrating at once, intensity. */
  density: number;
  colors: readonly string[];
  /** Directions particles may fly from here, in degrees (0 right, -90 up). */
  arc: readonly [number, number];
  /** A color that reads on this background, for speed lines and the like. */
  contrast: string;
  /** Where on screen a part of the character is right now. */
  point(anchor: Anchor): Point;
  crown(on: boolean): void;
}

/** The most a character squashes (as a fraction of its height), however heavy and however hard it lands. */
const MAX_SQUASH = 0.3;

/** A duration in seconds, adjusted for the character's tempo. */
export const dur = (c: Ctx, seconds: number) => seconds / c.p.tempo;
const from = (c: Ctx, at?: number) => at ?? c.cursor;
/** Records that a move runs until `end`, and returns it. */
export function mark(c: Ctx, end: number) {
  c.cursor = Math.max(c.cursor, end);
  return end;
}
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
export const feet = (c: Ctx) => `50% ${pct(c.bounds.bottom)}`;
export const middle = (c: Ctx) => `50% ${pct((c.bounds.top + c.bounds.bottom) / 2)}`;

/** Back to standing: no offset, no turn, no squash, no glow. */
export function settle(c: Ctx, length = 0.12, at?: number) {
  const t = from(c, at);
  const { move, turn, squash, aura } = c.rig;
  const v = { duration: length, ease: 'power2.out' };
  c.tl
    .to(move, { ...v, xPercent: 0, yPercent: 0, opacity: 1 }, t)
    .to(turn, { ...v, rotation: '0_short', rotationY: 0, scaleX: 1 }, t)
    .to(squash, { ...v, scaleX: 1, scaleY: 1 }, t)
    .to(aura, { ...v, opacity: 0, scale: 1 }, t)
    .set(turn, { transformOrigin: feet(c) }, t + length);
  return mark(c, t + length);
}

export function squashTo(c: Ctx, scaleX: number, scaleY: number, length: number, ease = 'power2.out', at?: number) {
  const t = from(c, at);
  c.tl.to(c.rig.squash, { scaleX, scaleY, duration: length, ease }, t);
  return mark(c, t + length);
}

/** Bend the knees: anticipation before a jump, or a nod. */
export function crouch(c: Ctx, depth = 1, length = 0.16, at?: number) {
  const k = Math.min(MAX_SQUASH, 0.15 * depth * c.p.squish);
  return squashTo(c, 1 + k * 0.75, 1 - k, dur(c, length), 'power2.out', at);
}

/** Spring back to normal proportions, wobbling more for springy characters. */
export function springBack(c: Ctx, at?: number, length = 0.55) {
  const t = from(c, at);
  const s = c.p.spring;
  const L = dur(c, length) * (1 + s * 0.5);
  c.tl.to(c.rig.squash, { scaleX: 1, scaleY: 1, duration: L, ease: `elastic.out(${(1 + s * 0.25).toFixed(2)}, ${(0.5 - s * 0.25).toFixed(2)})` }, t);
  return mark(c, t + L * 0.55); // the wobble trails off under whatever comes next
}

/** Hitting the ground: a quick squash, then spring back. */
export function land(c: Ctx, at?: number, strength = 1) {
  const t = from(c, at);
  const k = Math.min(MAX_SQUASH, 0.21 * c.p.squish * strength);
  c.tl.to(c.rig.squash, { scaleX: 1 + k * 0.8, scaleY: 1 - k, duration: 0.07, ease: 'power3.out' }, t);
  return springBack(c, t + 0.07);
}

export interface JumpOptions {
  /** Height in percent of the character's size. */
  height?: number;
  /** Seconds to hang at the top. */
  hang?: number;
  /** Cartwheel turns in the air (negative turns the other way). */
  spins?: number;
  /** Pirouettes in the air: turns around the vertical axis, like a spinning cut-out. */
  twirls?: number;
  /** Sideways travel, in percent; the character comes back down there. */
  travel?: number;
  /** How deep the crouch before take-off is (0 skips it, for quick hops). */
  prep?: number;
  /** How hard the landing squashes. */
  impact?: number;
  /** Seconds from take-off to touchdown, however floaty the character (a jump timed to something). */
  air?: number;
  /** Runs at touchdown (for dust and impact lines). */
  onLand?: () => void;
  at?: number;
}

/** A full jump: crouch, stretch on the way up, round out at the top, fall, land, spring back. */
export function jump(c: Ctx, o: JumpOptions = {}) {
  const { tl, rig, p } = c;
  const t = from(c, o.at);
  const h = (o.height ?? 40) * c.amp * p.energy;
  const sq = p.squish;
  const prep = (o.prep ?? 1) > 0 ? dur(c, 0.12) : 0;
  const rise = dur(c, 0.16 + h / 300) * (1 + p.float * 0.8);
  const hang = (o.hang ?? 0) * (1 + p.float);
  const drop = rise * (0.78 + p.float * 0.6);
  const fit = o.air ? Math.max(0.1, o.air - hang) / (rise + drop) : 1;
  const air = rise * fit;
  const fall = drop * fit;
  const up = t + prep;
  const top = up + air;
  const down = top + hang;
  const ground = down + fall;
  const floaty = p.float > 0.5;

  if (prep) tl.to(rig.squash, { scaleY: 1 - 0.16 * sq * (o.prep ?? 1), scaleX: 1 + 0.12 * sq * (o.prep ?? 1), duration: prep, ease: 'power2.out' }, t);
  tl.to(rig.squash, { scaleY: 1 + 0.14 * sq, scaleX: 1 - 0.09 * sq, duration: air * 0.4, ease: 'power2.out' }, up)
    .to(rig.squash, { scaleY: 1, scaleX: 1, duration: air * 0.6, ease: 'sine.inOut' }, up + air * 0.4)
    .to(rig.move, { yPercent: -h, duration: air, ease: floaty ? 'sine.out' : 'power2.out' }, up)
    .to(rig.move, { yPercent: 0, duration: fall, ease: floaty ? 'sine.in' : 'power2.in' }, down)
    .to(rig.squash, { scaleY: 1 + 0.07 * sq, scaleX: 1 - 0.05 * sq, duration: fall * 0.5, ease: 'power1.in' }, down + fall * 0.5);
  if (o.travel) tl.to(rig.move, { xPercent: `+=${o.travel * c.amp}`, duration: ground - up, ease: 'sine.inOut' }, up);
  if (o.spins) {
    tl.set(rig.turn, { transformOrigin: middle(c) }, up)
      .to(rig.turn, { rotation: 360 * o.spins, duration: ground - up, ease: 'power1.inOut' }, up)
      .set(rig.turn, { rotation: 0, transformOrigin: feet(c) }, ground);
  }
  if (o.twirls) {
    tl.to(rig.turn, { rotationY: 360 * o.twirls, duration: ground - up, ease: 'power1.inOut' }, up).set(rig.turn, { rotationY: 0 }, ground);
  }
  if (o.onLand) tl.call(o.onLand, undefined, ground);
  return land(c, ground, o.impact ?? 1);
}

/** A run of hops, one per height. */
export function hops(c: Ctx, heights: number[], at?: number) {
  let t = from(c, at);
  heights.forEach((height, i) => {
    t = jump(c, { height, at: t, prep: i === 0 ? 1 : 0.5 });
  });
  return mark(c, t);
}

/**
 * Running flat out to the right for `length` seconds, on the spot (moving across the screen is up to
 * the caller): leaning in, bounding from stride to stride with a squash on each footfall, and rocking
 * from foot to foot (waddlers more). Floaty characters take a few long, drifting bounds, quick ones
 * many short ones. `onStep` runs at each footfall, for dust.
 */
export function gallop(c: Ctx, { length, lean = 12, onStep, at }: { length: number; lean?: number; onStep?: () => void; at?: number }) {
  const t = from(c, at);
  const { p, rig } = c;
  const n = Math.max(2, Math.round(length / (dur(c, 0.19) * (1 + p.float * 0.8))));
  const b = length / n;
  const h = 15 * c.amp * p.energy * (1 + p.float * 0.6) * (0.8 + p.spring * 0.4);
  const k = Math.min(MAX_SQUASH, 0.13 * p.squish);
  const rock = p.idle === 'waddle' ? 8 : 3;
  const floaty = p.float > 0.5;
  for (let i = 0; i < n; i++) {
    const ti = t + i * b;
    c.tl
      .to(rig.squash, { scaleY: 1 - k, scaleX: 1 + k * 0.7, duration: b * 0.15, ease: 'power2.out' }, ti)
      .to(rig.squash, { scaleY: 1 + k * 0.5, scaleX: 1 - k * 0.3, duration: b * 0.3, ease: 'power2.out' }, ti + b * 0.15)
      .to(rig.squash, { scaleY: 1, scaleX: 1, duration: b * 0.3, ease: 'sine.inOut' }, ti + b * 0.45)
      .to(rig.move, { yPercent: -h, duration: b * 0.45, ease: floaty ? 'sine.out' : 'power2.out' }, ti + b * 0.15)
      .to(rig.move, { yPercent: 0, duration: b * 0.4, ease: floaty ? 'sine.in' : 'power2.in' }, ti + b * 0.6)
      .to(rig.turn, { rotation: (lean + (i % 2 ? -rock : rock)) * c.zest, duration: b, ease: 'sine.inOut' }, ti);
    if (onStep) c.tl.call(onStep, undefined, ti);
  }
  return mark(c, t + length);
}

/** A pirouette on the spot: the cut-out turns around its vertical axis, rising onto its toes. */
export function twirl(c: Ctx, { turns = 1, length = 0.7, lift = 8, at }: { turns?: number; length?: number; lift?: number; at?: number } = {}) {
  const t = from(c, at);
  const L = dur(c, length) * turns;
  c.tl
    .to(c.rig.turn, { rotationY: 360 * turns, duration: L, ease: 'power2.inOut' }, t)
    .to(c.rig.move, { yPercent: -lift * c.amp, duration: L / 2, ease: 'sine.out' }, t)
    .to(c.rig.move, { yPercent: 0, duration: L / 2, ease: 'sine.in' }, t + L / 2)
    .set(c.rig.turn, { rotationY: 0 }, t + L);
  return mark(c, t + L);
}

/** Lean over from the feet, hold, and (unless `back` is false) come back. */
export function tilt(c: Ctx, angle: number, { length = 0.25, hold = 0.3, back = true, at }: { length?: number; hold?: number; back?: boolean; at?: number } = {}) {
  const t = from(c, at);
  const L = dur(c, length);
  c.tl.to(c.rig.turn, { rotation: angle * c.zest, duration: L, ease: 'back.out(2)' }, t);
  if (!back) return mark(c, t + L + hold);
  const B = dur(c, 0.35);
  c.tl.to(c.rig.turn, { rotation: 0, duration: B, ease: 'sine.inOut' }, t + L + hold);
  return mark(c, t + L + hold + B);
}

/** Rock back and forth from the feet, settling down. */
export function wiggle(c: Ctx, { angle = 10, count = 4, beat = 0.11, at }: { angle?: number; count?: number; beat?: number; at?: number } = {}) {
  const t = from(c, at);
  const b = dur(c, beat);
  for (let i = 0; i < count; i++) {
    const a = angle * c.zest * (1 - i / (count * 1.8));
    c.tl.to(c.rig.turn, { rotation: i % 2 ? -a : a, duration: b, ease: 'sine.inOut' }, t + i * b);
  }
  c.tl.to(c.rig.turn, { rotation: 0, duration: b, ease: 'sine.out' }, t + count * b);
  return mark(c, t + (count + 1) * b);
}

/** Shake side to side, scaled by how jittery the character is. */
export function shake(c: Ctx, { amount = 5, count = 8, beat = 0.045, at }: { amount?: number; count?: number; beat?: number; at?: number } = {}) {
  const t = from(c, at);
  const a = amount * (0.5 + c.p.jitter) * c.zest;
  for (let i = 0; i < count; i++) {
    c.tl.to(c.rig.move, { xPercent: (i % 2 ? -a : a) * (1 - i / (count + 2)), duration: beat, ease: 'sine.inOut' }, t + i * beat);
  }
  c.tl.to(c.rig.move, { xPercent: 0, duration: beat, ease: 'sine.out' }, t + count * beat);
  return mark(c, t + (count + 1) * beat);
}

/** Swing like a pendulum from the feet. */
export function sway(c: Ctx, { angle = 8, count = 4, beat = 0.4, at }: { angle?: number; count?: number; beat?: number; at?: number } = {}) {
  const t = from(c, at);
  const b = dur(c, beat);
  for (let i = 0; i < count; i++) {
    c.tl.to(c.rig.turn, { rotation: (i % 2 ? -angle : angle) * c.zest, duration: b, ease: 'sine.inOut' }, t + i * b);
  }
  c.tl.to(c.rig.turn, { rotation: 0, duration: b * 0.7, ease: 'sine.out' }, t + count * b);
  return mark(c, t + count * b + b * 0.7);
}

/** The victory shuffle: step side to side on the beat, leaning into each step, with a bounce. */
export function sideStep(c: Ctx, { count = 4, beat = 0.26, step = 14, at }: { count?: number; beat?: number; step?: number; at?: number } = {}) {
  const t = from(c, at);
  const b = dur(c, beat);
  const sq = c.p.squish;
  const dir0 = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i < count; i++) {
    const dir = i % 2 ? -dir0 : dir0;
    const ti = t + i * b;
    c.tl
      .to(c.rig.move, { xPercent: step * dir * c.amp, duration: b, ease: 'power2.inOut' }, ti)
      .to(c.rig.turn, { rotation: 7 * dir * c.zest, duration: b, ease: 'power2.inOut' }, ti)
      .to(c.rig.move, { yPercent: -7 * c.amp, duration: b / 2, ease: 'power1.out' }, ti)
      .to(c.rig.move, { yPercent: 0, duration: b / 2, ease: 'power1.in' }, ti + b / 2)
      .to(c.rig.squash, { scaleY: 1 - 0.08 * sq, scaleX: 1 + 0.06 * sq, duration: b * 0.2, ease: 'power1.out' }, ti + b * 0.8)
      .to(c.rig.squash, { scaleY: 1, scaleX: 1, duration: b * 0.3, ease: 'power1.out' }, ti + b);
  }
  const end = t + count * b;
  c.tl.to(c.rig.move, { xPercent: 0, duration: b, ease: 'power2.out' }, end).to(c.rig.turn, { rotation: 0, duration: b, ease: 'power2.out' }, end);
  return mark(c, end + b);
}

/** Side-to-side dancing: flip to face the other way on each beat, with a hop. */
export function twist(c: Ctx, { count = 4, beat = 0.24, at }: { count?: number; beat?: number; at?: number } = {}) {
  const t = from(c, at);
  const b = dur(c, beat);
  for (let i = 0; i < count; i++) {
    const ti = t + i * b;
    c.tl
      .to(c.rig.turn, { scaleX: i % 2 ? 1 : -1, duration: b * 0.3, ease: 'power2.inOut' }, ti)
      .to(c.rig.move, { yPercent: -6 * c.amp, duration: b * 0.4, ease: 'power1.out' }, ti)
      .to(c.rig.move, { yPercent: 0, duration: b * 0.4, ease: 'power1.in' }, ti + b * 0.4);
  }
  c.tl.to(c.rig.turn, { scaleX: 1, duration: b * 0.3, ease: 'power2.inOut' }, t + count * b);
  return mark(c, t + count * b + b * 0.3);
}

/** Bounce on the spot to a rhythm, squashing on every beat. */
export function bob(c: Ctx, { count = 4, beat = 0.24, depth = 0.09, at }: { count?: number; beat?: number; depth?: number; at?: number } = {}) {
  const t = from(c, at);
  const b = dur(c, beat);
  const k = depth * c.p.squish;
  for (let i = 0; i < count; i++) {
    const ti = t + i * b;
    c.tl
      .to(c.rig.squash, { scaleY: 1 - k, scaleX: 1 + k * 0.7, duration: b * 0.35, ease: 'power2.out' }, ti)
      .to(c.rig.squash, { scaleY: 1 + k * 0.3, scaleX: 1 - k * 0.2, duration: b * 0.4, ease: 'power2.out' }, ti + b * 0.35)
      .to(c.rig.move, { yPercent: -4 * c.amp, duration: b * 0.4, ease: 'power1.out' }, ti + b * 0.35)
      .to(c.rig.move, { yPercent: 0, duration: b * 0.25, ease: 'power1.in' }, ti + b * 0.75);
  }
  c.tl.to(c.rig.squash, { scaleY: 1, scaleX: 1, duration: b * 0.4, ease: 'power2.out' }, t + count * b);
  return mark(c, t + count * b + b * 0.4);
}

/** A penguin waddle: rock from foot to foot with a little lift, optionally travelling. */
export function waddle(c: Ctx, { count = 4, beat = 0.2, travel = 0, at }: { count?: number; beat?: number; travel?: number; at?: number } = {}) {
  const t = from(c, at);
  const b = dur(c, beat);
  for (let i = 0; i < count; i++) {
    const dir = i % 2 ? -1 : 1;
    const ti = t + i * b;
    c.tl
      .to(c.rig.turn, { rotation: 9 * dir * c.zest, duration: b, ease: 'sine.inOut' }, ti)
      .to(c.rig.move, { yPercent: -3.5 * c.amp, duration: b / 2, ease: 'sine.out' }, ti)
      .to(c.rig.move, { yPercent: 0, duration: b / 2, ease: 'sine.in' }, ti + b / 2);
    if (travel) c.tl.to(c.rig.move, { xPercent: travel * c.amp * (i < count / 2 ? 1 : -1), duration: b, ease: 'none' }, ti);
  }
  c.tl.to(c.rig.turn, { rotation: 0, duration: b, ease: 'sine.out' }, t + count * b);
  if (travel) c.tl.to(c.rig.move, { xPercent: 0, duration: b, ease: 'sine.out' }, t + count * b);
  return mark(c, t + count * b + b);
}

/** Float up, hang there, drift back down, leaning a little (unless `lean` is false, under a sway). */
export function floatUp(
  c: Ctx,
  { height = 18, length = 0.9, hold = 0.25, lean = true, at }: { height?: number; length?: number; hold?: number; lean?: boolean; at?: number } = {},
) {
  const t = from(c, at);
  const L = dur(c, length);
  const h = height * c.amp * (0.7 + c.p.float * 0.5);
  c.tl.to(c.rig.move, { yPercent: -h, duration: L, ease: 'sine.inOut' }, t).to(c.rig.move, { yPercent: 0, duration: L * 1.2, ease: 'sine.inOut' }, t + L + hold);
  if (lean) {
    c.tl
      .to(c.rig.turn, { rotation: 4 * c.zest, duration: L, ease: 'sine.inOut' }, t)
      .to(c.rig.turn, { rotation: 0, duration: L * 1.2, ease: 'sine.inOut' }, t + L + hold);
  }
  return mark(c, t + L * 2.2 + hold);
}

/** Shoulders down: sink a little and lean. Stays down until `recover`. */
export function slump(c: Ctx, { depth = 1, length = 0.5, lean = 6, at }: { depth?: number; length?: number; lean?: number; at?: number } = {}) {
  const t = from(c, at);
  const L = dur(c, length);
  const k = 0.12 * depth * c.p.squish;
  c.tl
    .to(c.rig.squash, { scaleY: 1 - k, scaleX: 1 + k * 0.6, duration: L, ease: 'power2.out' }, t)
    .to(c.rig.turn, { rotation: lean * c.zest * (Math.random() < 0.5 ? -1 : 1), duration: L, ease: 'sine.out' }, t)
    .to(c.rig.move, { yPercent: 3 * c.amp, duration: L, ease: 'power2.out' }, t);
  return mark(c, t + L);
}

/** Back up from a slump, with a little bounce to show it's all fine. */
export function recover(c: Ctx, { bounce = true, at }: { bounce?: boolean; at?: number } = {}) {
  const t = from(c, at);
  const L = dur(c, 0.35);
  c.tl
    .to(c.rig.turn, { rotation: 0, duration: L, ease: 'power2.out' }, t)
    .to(c.rig.move, { yPercent: 0, duration: L, ease: 'power2.out' }, t)
    .to(c.rig.squash, { scaleY: 1, scaleX: 1, duration: L, ease: 'power2.out' }, t);
  return bounce ? jump(c, { height: 10, prep: 0.4, at: t + L * 0.6 }) : mark(c, t + L);
}

/** Jelly wobble: alternate wide-and-short with tall-and-thin, settling down. */
export function wobble(c: Ctx, { count = 5, beat = 0.11, amount = 0.09, at }: { count?: number; beat?: number; amount?: number; at?: number } = {}) {
  const t = from(c, at);
  const b = dur(c, beat);
  const k = amount * c.p.squish;
  for (let i = 0; i < count; i++) {
    const s = k * (1 - i / (count + 1)) * (i % 2 ? -1 : 1);
    c.tl.to(c.rig.squash, { scaleX: 1 + s, scaleY: 1 - s, duration: b, ease: 'sine.inOut' }, t + i * b);
  }
  c.tl.to(c.rig.squash, { scaleX: 1, scaleY: 1, duration: b, ease: 'sine.out' }, t + count * b);
  return mark(c, t + (count + 1) * b);
}

/** Puff up big and spring back. */
export function pop(c: Ctx, { scale = 1.22, at }: { scale?: number; at?: number } = {}) {
  const t = from(c, at);
  const s = 1 + (scale - 1) * Math.min(1.3, c.zest);
  c.tl.to(c.rig.squash, { scaleX: s, scaleY: s, duration: 0.14, ease: 'back.out(3)' }, t);
  return springBack(c, t + 0.14, 0.6);
}

/** Fall in from above, stretched, and land with a squash. Hidden until it starts. */
export function dropIn(c: Ctx, { height = 160, length = 0.34, onLand, at }: { height?: number; length?: number; onLand?: () => void; at?: number } = {}) {
  const t = from(c, at);
  const L = dur(c, length) * (1 + c.p.float * 0.8);
  // fromTo with immediateRender hides the character at once, so it never shows in place first
  c.tl
    .fromTo(c.rig.move, { yPercent: -height, opacity: 0 }, { yPercent: 0, duration: L, ease: c.p.float > 0.5 ? 'sine.in' : 'power2.in', immediateRender: true }, t)
    .to(c.rig.move, { opacity: 1, duration: L * 0.45, ease: 'power1.in' }, t)
    .fromTo(c.rig.squash, { scaleY: 1.22, scaleX: 0.86 }, { scaleY: 1.1, scaleX: 0.93, duration: L, ease: 'none', immediateRender: true }, t);
  if (onLand) c.tl.call(onLand, undefined, t + L);
  return land(c, t + L, 1.3);
}

/** Lean back from the feet, confident, and hold it. */
export function lean(c: Ctx, { angle = -11, length = 0.3, hold = 0.6, at }: { angle?: number; length?: number; hold?: number; at?: number } = {}) {
  const t = from(c, at);
  const L = dur(c, length);
  c.tl
    .to(c.rig.turn, { rotation: angle * c.zest, duration: L, ease: 'back.out(1.6)' }, t)
    .to(c.rig.move, { xPercent: -angle * 0.4 * c.amp, duration: L, ease: 'power2.out' }, t)
    .to(c.rig.turn, { rotation: 0, duration: L, ease: 'power2.inOut' }, t + L + hold)
    .to(c.rig.move, { xPercent: 0, duration: L, ease: 'power2.inOut' }, t + L + hold);
  return mark(c, t + L * 2 + hold);
}

/** Facing left or right (the picture mirrored), instantly or over `length`. */
export function face(c: Ctx, dir: 1 | -1, length = 0.12, at?: number) {
  const t = from(c, at);
  c.tl.to(c.rig.turn, { scaleX: dir, duration: length, ease: 'power2.inOut' }, t);
  return mark(c, t + length);
}

/** Fade the glow behind the character in (and out again after `hold` seconds, unless null). */
export function glow(c: Ctx, color: string, { hold = 1.2, at }: { hold?: number | null; at?: number } = {}) {
  const t = from(c, at);
  c.tl
    .set(c.rig.aura, { '--aura': color }, t)
    .fromTo(c.rig.aura, { opacity: 0, scale: 0.6 }, { opacity: 0.85, scale: 1, duration: 0.35, ease: 'power2.out' }, t)
    .to(c.rig.aura, { scale: 1.08, duration: 0.5, ease: 'sine.inOut', yoyo: true, repeat: 3 }, t + 0.35);
  if (hold !== null) c.tl.to(c.rig.aura, { opacity: 0, duration: 0.5, ease: 'power1.in' }, t + 0.35 + hold);
  return t + 0.35;
}

/** Runs `effect` at time `at` of the routine (particles start from wherever the character is then). */
export function emit(c: Ctx, at: number, effect: () => void) {
  c.tl.call(effect, undefined, at);
  return at;
}
