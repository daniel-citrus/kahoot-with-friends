import gsap from 'gsap';
import { getSettings } from '../settings.ts';
import { pick, rand } from '../random.ts';
import type { Point } from '../types.ts';
import { PALETTES, SPRITE, type Shape } from './shapes.ts';

// The effects layer: one fixed, click-through overlay over the whole page that every particle
// lives in, so effects never shift the layout or get clipped by a row. Particle elements are
// pooled and reused, and there's a cap on how many are alive at once: when a big moment wants more
// than the budget, the extra particles are skipped rather than slowing everything down.
//
// The many-particle effects (bursts, rising sparkles, confetti, firework sparks) fly on a small
// engine: one callback per frame moves them all, writing one transform each. The few-particle
// ones (rings, bolts, rockets, floating points) are ordinary GSAP tweens.

const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const BASE_BUDGET = coarse ? 110 : 240; // phones get fewer
const DEG = Math.PI / 180;

let quality = 1; // drops to 0.5 when frames run long (director.ts)
let layer: HTMLDivElement | null = null;

interface Particle {
  el: HTMLElement; // position, scale and fade
  inner: HTMLElement; // a second transform for tweened effects (sway, wobble) that would fight the first
  use: SVGUseElement | null; // null for floating score text
}

const pool: Particle[] = [];
const textPool: Particle[] = [];
const tweened = new Map<Particle, gsap.core.Timeline>(); // tweened particles on screen

export const setQuality = (q: number) => {
  quality = q;
};
export const particleCount = () => tweened.size + flights.length;
const budget = () => {
  const s = getSettings();
  return s.particles && s.level === 'full' ? Math.round(BASE_BUDGET * quality * Math.min(1.25, s.intensity)) : 0;
};
/** Scales a requested particle count by the intensity setting. */
const scaled = (n: number) => Math.round(n * getSettings().intensity);

function host(): HTMLDivElement {
  if (layer?.isConnected) return layer;
  layer = document.createElement('div');
  layer.className = 'fx-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = SPRITE;
  document.body.append(layer);
  pool.length = 0;
  textPool.length = 0;
  return layer;
}

/** A pooled particle showing `shape`, or null when the budget's spent. Hidden until it's placed. */
function take(shape: Shape, color: string, px: number): Particle | null {
  if (particleCount() >= budget()) return null;
  let p = pool.pop();
  if (!p) {
    const el = document.createElement('span');
    el.className = 'fx-p';
    el.innerHTML = '<i><svg viewBox="0 0 24 24"><use/></svg></i>';
    host().append(el);
    p = { el, inner: el.firstElementChild as HTMLElement, use: el.querySelector('use')! };
  }
  p.use!.setAttribute('href', `#fx-${shape}`);
  p.el.style.color = color;
  p.el.style.width = p.el.style.height = `${Math.round(px)}px`;
  return p;
}

/** A particle for a tweened effect, reset and showing. */
function takeTweened(shape: Shape, color: string, px: number) {
  const p = take(shape, color, px);
  if (!p) return null;
  gsap.set(p.el, { xPercent: -50, yPercent: -50, x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, visibility: 'visible' });
  gsap.set(p.inner, { x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 });
  return p;
}

/** The particle's animation; when it ends the particle goes back in the pool. */
function animate(p: Particle, vars: gsap.TimelineVars = {}) {
  const tl = gsap.timeline({ ...vars, onComplete: () => give(p) });
  tweened.set(p, tl);
  return tl;
}

function give(p: Particle) {
  if (!tweened.delete(p)) return;
  p.el.style.visibility = 'hidden';
  (p.use ? pool : textPool).push(p);
}

// ---------- The particle engine ----------

type Ease = (k: number) => number;
const EASE = {
  linear: (k: number) => k,
  out2: (k: number) => 1 - (1 - k) ** 2,
  out3: (k: number) => 1 - (1 - k) ** 3,
  sine: (k: number) => Math.sin((k * Math.PI) / 2),
  expo: (k: number) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k)),
  inOut: (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2),
};
/** Overshoots a little and settles, for popping in. */
const popEase = (k: number) => 1 + 3.5 * (k - 1) ** 3 + 2.5 * (k - 1) ** 2;

interface Flight {
  p: Particle;
  /** Seconds since it appeared; negative while it waits its turn. */
  age: number;
  life: number;
  x: number;
  y: number;
  /** Travel by the end, eased. */
  dx: number;
  dy: number;
  ease: Ease;
  /** Pixels fallen by the end, speeding up as it goes. */
  drop: number;
  /** Swinging side to side: pixels, and half-swings over its life. */
  sway: number;
  swings: number;
  /** Degrees: starting angle, and how far it turns by the end. */
  rot: number;
  spin: number;
  scale: number;
  /** Seconds to pop in from nothing (0 appears at full size). */
  pop: number;
  /** How far through its life it starts to fade. */
  fade: number;
  shrink: boolean;
  /** Confetti flips per second (0 for none). */
  flutter: number;
  /** Circles its start point at this radius instead of travelling (0 for no). */
  orbit: number;
  shown: boolean;
}

const flights: Flight[] = [];
let flying = false;

function fly(p: Particle, f: Partial<Omit<Flight, 'p'>> & { life: number; x: number; y: number }) {
  const flight: Flight = {
    age: 0,
    dx: 0,
    dy: 0,
    ease: EASE.out3,
    drop: 0,
    sway: 0,
    swings: 1,
    rot: 0,
    spin: 0,
    scale: 1,
    pop: 0,
    fade: 0.65,
    shrink: false,
    flutter: 0,
    orbit: 0,
    shown: false,
    ...f,
    p,
  };
  p.inner.style.transform = '';
  p.el.style.opacity = '1';
  flights.push(flight);
  draw(flight);
  if (!flying) {
    flying = true;
    gsap.ticker.add(step);
  }
}

function step(_time: number, deltaMs: number) {
  // Follows the speed setting like everything else; a long gap (a hidden tab) counts as one frame
  const dt = (Math.min(100, deltaMs) / 1000) * gsap.globalTimeline.timeScale();
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    f.age += dt;
    if (f.age < f.life) {
      draw(f);
      continue;
    }
    flights[i] = flights[flights.length - 1];
    flights.pop();
    f.p.el.style.visibility = 'hidden';
    pool.push(f.p);
  }
  if (flights.length === 0) {
    gsap.ticker.remove(step);
    flying = false;
  }
}

function draw(f: Flight) {
  if (f.age < 0) return;
  const { el } = f.p;
  if (!f.shown) {
    f.shown = true;
    el.style.visibility = 'visible';
  }
  const k = Math.min(1, f.age / f.life);
  let x: number;
  let y: number;
  let r = 0;
  if (f.orbit) {
    const angle = (f.rot + f.spin * EASE.inOut(k)) * DEG;
    const radius = f.orbit * (k > 0.75 ? 1 + (k - 0.75) * 2.8 : 1); // flung outward at the end
    x = f.x + Math.cos(angle) * radius;
    y = f.y + Math.sin(angle) * radius;
  } else {
    const e = f.ease(k);
    x = f.x + f.dx * e + (f.sway ? f.sway * Math.sin(k * Math.PI * f.swings) : 0);
    y = f.y + f.dy * e + f.drop * k * k;
    r = f.rot + f.spin * EASE.out2(k);
  }
  let s = f.pop && f.age < f.pop ? f.scale * popEase(f.age / f.pop) : f.scale;
  if (k > f.fade) {
    const q = (k - f.fade) / (1 - f.fade);
    el.style.opacity = (1 - q).toFixed(3);
    if (f.shrink) s *= 1 - q * 0.6;
  }
  const sx = f.flutter ? s * (0.15 + 0.85 * Math.abs(Math.cos(f.age * f.flutter * Math.PI))) : s;
  el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) rotate(${r.toFixed(1)}deg) scale(${sx.toFixed(3)},${s.toFixed(3)})`;
}

// ---------- Effects ----------

/** A particle's size: a fraction of the character's width, kept within readable limits. */
const sized = (pt: Point, range: readonly [number, number]) => Math.min(46, Math.max(7, pt.size * rand(range[0], range[1])));

/** A group of particles thrown from one point. */
export interface Spray {
  shapes: readonly Shape[];
  colors: readonly string[];
  count: number;
  /** Directions they may fly, in degrees: 0 is right, -90 is up. */
  arc?: readonly [number, number];
  /** How far they fly, in character widths. */
  reach?: readonly [number, number];
  /** Particle size, in character widths. */
  size?: readonly [number, number];
  /** How far they've dropped by the end, in character widths. */
  gravity?: number;
  life?: readonly [number, number];
  /** Most they turn, in degrees. */
  spin?: number;
  /** Seconds between one particle and the next. */
  stagger?: number;
}

/** Particles explode outward, arc down and fade: stars, hearts, sparkles. */
export function burst(pt: Point, o: Spray) {
  const n = scaled(o.count);
  const [from, to] = o.arc ?? [-180, 180];
  const reach = o.reach ?? [0.7, 1.3];
  for (let i = 0; i < n; i++) {
    const p = take(pick(o.shapes), pick(o.colors), sized(pt, o.size ?? [0.14, 0.22]));
    if (!p) return;
    const angle = rand(from, to) * DEG;
    const dist = pt.size * rand(reach[0], reach[1]);
    fly(p, {
      age: -i * (o.stagger ?? 0),
      life: rand(...(o.life ?? [0.7, 1.1])),
      x: pt.x,
      y: pt.y,
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist,
      drop: pt.size * (o.gravity ?? 0.45),
      rot: rand(-20, 20),
      spin: rand(-1, 1) * (o.spin ?? 160),
      scale: rand(0.75, 1.1),
      pop: 0.16,
      shrink: true,
    });
  }
}

/** Particles drift upward, swaying, and fade: rising stars, hearts, notes, bubbles, dreams. */
export function rise(pt: Point, o: Spray & { spread?: number }) {
  const n = scaled(o.count);
  const reach = o.reach ?? [0.8, 1.4];
  const spread = o.spread ?? 0.4;
  for (let i = 0; i < n; i++) {
    const p = take(pick(o.shapes), pick(o.colors), sized(pt, o.size ?? [0.14, 0.22]));
    if (!p) return;
    fly(p, {
      age: -i * (o.stagger ?? 0.08),
      life: rand(...(o.life ?? [1, 1.5])),
      x: pt.x + rand(-spread, spread) * pt.size,
      y: pt.y,
      dy: -pt.size * rand(reach[0], reach[1]),
      ease: EASE.sine,
      sway: rand(0.08, 0.18) * pt.size * (Math.random() < 0.5 ? -1 : 1),
      rot: rand(-20, 20),
      scale: rand(0.8, 1.1),
      pop: 0.25,
      fade: 0.6,
    });
  }
}

/** Cartoon sweat: drops fly off the head and fall. */
export function sweat(pt: Point, count: number) {
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? -1 : 1;
    const p = take('drop', PALETTES.sweat[0], sized(pt, [0.12, 0.16]));
    if (!p) return;
    fly(p, {
      age: -i * 0.12,
      life: 0.6,
      x: pt.x + side * pt.size * rand(0.22, 0.34),
      y: pt.y,
      dx: side * pt.size * 0.25,
      ease: EASE.out2,
      drop: pt.size * 0.45,
      rot: side * 25,
      pop: 0.12,
      fade: 0.7,
    });
  }
}

/** A little cloud of breath drifting off: the sigh after a miss. */
export function sigh(pt: Point) {
  const p = takeTweened('cloud', PALETTES.sigh[0], sized(pt, [0.26, 0.3]));
  if (!p) return;
  const side = Math.random() < 0.5 ? -1 : 1;
  gsap.set(p.el, { x: pt.x + side * pt.size * 0.2, y: pt.y, scale: 0.3, opacity: 0.95 });
  animate(p)
    .to(p.el, { x: pt.x + side * pt.size * 0.55, y: pt.y - pt.size * 0.12, scale: 1, duration: 1.1, ease: 'power2.out' }, 0)
    .to(p.el, { opacity: 0, duration: 0.5, ease: 'power1.in' }, 0.6);
}

/** Paper confetti: a popper burst from a point, or a shower across the whole screen. */
export function confetti(o: { colors: readonly string[]; count: number; from?: Point }) {
  const n = scaled(o.count);
  const w = innerWidth;
  const h = innerHeight;
  for (let i = 0; i < n; i++) {
    const size = o.from ? sized(o.from, [0.09, 0.13]) : Math.min(w, h) * rand(0.014, 0.022);
    const p = take('confetti', pick(o.colors), size);
    if (!p) return;
    const flutter = rand(1.6, 2.8);
    if (o.from) {
      const angle = rand(-140, -40) * DEG;
      const dist = o.from.size * rand(0.8, 1.8);
      const life = rand(1.2, 1.8);
      fly(p, {
        life,
        x: o.from.x,
        y: o.from.y,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        ease: EASE.expo,
        drop: o.from.size * 1.4,
        rot: rand(0, 360),
        spin: rand(-360, 360),
        fade: 1 - 0.4 / life,
        flutter,
      });
    } else {
      const life = rand(2.4, 3.8);
      fly(p, {
        age: -rand(0, 0.9),
        life,
        x: rand(0, w),
        y: -size * 2,
        dy: h * rand(0.75, 1.05),
        ease: EASE.linear,
        sway: rand(-0.06, 0.06) * w,
        swings: 2,
        rot: rand(0, 360),
        spin: rand(-540, 540),
        fade: 1 - 0.5 / life,
        flutter,
      });
    }
  }
}

/** Fireworks: rockets climb into `area` (page pixels) and burst into rings of sparks. */
export function fireworks(o: { colors: readonly string[]; shells: number; area: { left: number; right: number; top: number; bottom: number } }) {
  const unit = Math.min(innerWidth, innerHeight);
  const shells = Math.max(1, scaled(o.shells));
  let at = 0;
  for (let s = 0; s < shells; s++) {
    at += rand(0.3, 0.6);
    const x = rand(o.area.left, o.area.right);
    const y = rand(o.area.top, o.area.bottom);
    const color = pick(o.colors);
    const rocket = takeTweened('dot', color, unit * 0.012);
    if (!rocket) return;
    const startY = Math.min(innerHeight + 10, y + unit * 0.45);
    gsap.set(rocket.el, { x: x + rand(-30, 30), y: startY, opacity: 0, visibility: 'visible' });
    animate(rocket, { delay: at })
      .set(rocket.el, { opacity: 0.9 })
      .to(rocket.el, { x, y, duration: 0.55, ease: 'power2.out' })
      .to(rocket.el, { opacity: 0, scale: 0.3, duration: 0.1 })
      .call(() => shell({ x, y, size: unit * 0.16 }, color, o.colors));
  }
}

function shell(pt: Point, color: string, colors: readonly string[]) {
  const sparks = scaled(14);
  for (let i = 0; i < sparks; i++) {
    const p = take(i % 3 ? 'dot' : 'sparkle', i % 2 ? color : pick(colors), pt.size * (i % 3 ? 0.1 : 0.16));
    if (!p) break;
    const angle = (i / sparks) * 360 * DEG + rand(-0.1, 0.1);
    const dist = pt.size * rand(0.85, 1.1);
    fly(p, {
      life: rand(0.9, 1.2),
      x: pt.x,
      y: pt.y,
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist,
      ease: EASE.expo,
      drop: pt.size * 0.35,
      pop: 0.15,
      fade: 0.55,
    });
  }
  ring(pt, color, 2.2);
}

/** Sparkles circling a character, for a supercharged moment. */
export function orbit(pt: Point, o: { shapes: readonly Shape[]; colors: readonly string[]; count: number; turns?: number; life?: number }) {
  const n = scaled(o.count);
  for (let i = 0; i < n; i++) {
    const p = take(pick(o.shapes), pick(o.colors), sized(pt, [0.14, 0.18]));
    if (!p) return;
    fly(p, {
      life: o.life ?? 1.4,
      x: pt.x,
      y: pt.y,
      orbit: pt.size * 0.62,
      rot: (i / n) * 360,
      spin: 360 * (o.turns ?? 1.25),
      pop: 0.2,
      fade: 0.8,
    });
  }
}

/** A ring that grows and fades, for pops and landings. */
export function ring(pt: Point, color: string, grow = 2) {
  const p = takeTweened('ring', color, pt.size * 0.6);
  if (!p) return;
  gsap.set(p.el, { x: pt.x, y: pt.y, scale: 0.3 });
  animate(p)
    .to(p.el, { scale: grow, duration: 0.45, ease: 'power2.out' }, 0)
    .to(p.el, { opacity: 0, duration: 0.3, ease: 'power1.in' }, 0.12);
}

/** A cartoon thud at the feet: burst lines and two puffs of dust. */
export function impact(pt: Point, color: string = PALETTES.dark[0]) {
  const lines = takeTweened('impact', color, pt.size * 0.7);
  if (lines) {
    gsap.set(lines.el, { x: pt.x, y: pt.y, scale: 0.4, scaleY: 0.25 });
    animate(lines)
      .to(lines.el, { scale: 1.5, scaleY: 0.55, duration: 0.3, ease: 'power2.out' }, 0)
      .to(lines.el, { opacity: 0, duration: 0.2 }, 0.15);
  }
  for (const side of [-1, 1]) {
    const dust = takeTweened('cloud', PALETTES.light[0], pt.size * 0.24);
    if (!dust) return;
    gsap.set(dust.el, { x: pt.x + side * pt.size * 0.18, y: pt.y, scale: 0.4 });
    animate(dust)
      .to(dust.el, { x: pt.x + side * pt.size * 0.6, y: pt.y - pt.size * 0.06, scale: 1, duration: 0.55, ease: 'power2.out' }, 0)
      .to(dust.el, { opacity: 0, duration: 0.3 }, 0.3);
  }
}

/** Dust kicked up from the feet, puffing out toward `dir` (1 right, -1 left) as it grows and fades. */
export function dust(pt: Point, o: { dir: 1 | -1; count?: number }) {
  const n = scaled(o.count ?? 1);
  const x = pt.x + o.dir * pt.size * 0.15;
  const y = pt.y - pt.size * 0.06;
  for (let i = 0; i < n; i++) {
    const p = takeTweened('cloud', pick(PALETTES.dust), pt.size * rand(0.18, 0.26));
    if (!p) return;
    gsap.set(p.el, { x, y, scale: 0.3, rotation: rand(-20, 20) });
    animate(p, { delay: i * 0.05 })
      .to(p.el, { x: x + o.dir * pt.size * rand(0.25, 0.55), y: y - pt.size * rand(0.04, 0.16), scale: rand(0.85, 1.15), duration: rand(0.45, 0.6), ease: 'power2.out' }, 0)
      .to(p.el, { opacity: 0, duration: 0.3, ease: 'power1.in' }, 0.2);
  }
}

/** A cartoon cloud of dust left hanging where something dashed off toward `dir`: it billows, drifts back and fades. */
export function poof(pt: Point, o: { dir: 1 | -1; count: number }) {
  const n = scaled(o.count);
  for (let i = 0; i < n; i++) {
    const p = takeTweened('cloud', pick(PALETTES.dust), pt.size * rand(0.32, 0.46));
    if (!p) return;
    const angle = rand(-170, -10) * DEG;
    const r = pt.size * rand(0.12, 0.34);
    const x = pt.x + Math.cos(angle) * r;
    const y = pt.y - pt.size * 0.12 + Math.sin(angle) * r * 0.6;
    gsap.set(p.el, { x: pt.x, y: pt.y - pt.size * 0.1, scale: 0.2, rotation: rand(-25, 25) });
    animate(p, { delay: i * 0.025 })
      .to(p.el, { x, y, scale: rand(0.9, 1.25), duration: 0.3, ease: 'back.out(1.8)' }, 0)
      .to(p.el, { x: x - o.dir * pt.size * rand(0.05, 0.2), y: y - pt.size * 0.12, scale: '+=0.2', duration: 0.8, ease: 'sine.out' }, 0.3)
      .to(p.el, { opacity: 0, duration: 0.45, ease: 'power1.in' }, 0.6);
  }
}

/** Speed lines streaking past a character, the way a cartoon shows something fast. */
export function speedLines(pt: Point, o: { color: string; count: number; dir?: 1 | -1 }) {
  const dir = o.dir ?? 1;
  const n = scaled(o.count);
  for (let i = 0; i < n; i++) {
    const p = takeTweened('streak', o.color, pt.size * 0.5);
    if (!p) return;
    const y = pt.y + rand(-0.45, 0.45) * pt.size;
    gsap.set(p.el, { x: pt.x + dir * pt.size * 0.9, y, opacity: 0, scaleX: rand(1.6, 3), scaleY: 0.3 });
    animate(p, { delay: i * 0.05 })
      .to(p.el, { x: pt.x - dir * pt.size * 1.1, duration: 0.32, ease: 'power1.in' }, 0)
      .to(p.el, { opacity: 0.6, duration: 0.08 }, 0)
      .to(p.el, { opacity: 0, duration: 0.12 }, 0.2);
  }
}

/** Lightning bolts pop out beside a character (not above: it may jump into them). They pop and fade; nothing flashes. */
export function bolts(pt: Point, o: { colors: readonly string[]; count?: number }) {
  const angles = [-155, -25, 170, 10].slice(0, scaled(o.count ?? 3));
  angles.forEach((deg, i) => {
    const p = takeTweened('bolt', pick(o.colors), sized(pt, [0.26, 0.32]));
    if (!p) return;
    const d = pt.size * 0.62;
    const x = pt.x + Math.cos(deg * DEG) * d;
    const y = pt.y + Math.sin(deg * DEG) * d;
    gsap.set(p.el, { x, y, scale: 0, rotation: (deg + 90) * 0.4 });
    animate(p, { delay: i * 0.07 })
      .to(p.el, { scale: 1.15, duration: 0.18, ease: 'back.out(3)' })
      .to(p.inner, { rotation: 12, duration: 0.07, ease: 'sine.inOut', yoyo: true, repeat: 3 })
      .to(p.el, { scale: 0.6, opacity: 0, duration: 0.25, ease: 'power1.in' }, '+=0.15');
  });
}

/** Points floating up from a character: "+850". */
export function score(pt: Point, text: string, color = '#ffc93c') {
  if (particleCount() >= budget()) return;
  let p = textPool.pop();
  if (!p) {
    const el = Object.assign(document.createElement('span'), { className: 'fx-t' });
    host().append(el);
    p = { el, inner: el, use: null };
  }
  p.el.textContent = text;
  p.el.style.color = color;
  p.el.style.fontSize = `${Math.round(Math.min(40, Math.max(14, pt.size * 0.34)))}px`;
  gsap.set(p.el, { xPercent: -50, yPercent: -50, x: pt.x, y: pt.y, scale: 0.5, opacity: 0, visibility: 'visible' });
  animate(p)
    .to(p.el, { opacity: 1, scale: 1, duration: 0.25, ease: 'back.out(2.5)' }, 0)
    .to(p.el, { y: pt.y - pt.size * 0.75, duration: 1.2, ease: 'power2.out' }, 0)
    .to(p.el, { opacity: 0, duration: 0.35 }, 0.9);
}

/** Ends every effect at once (animations switched off, or the playground's reset). */
export function clearEffects() {
  for (const [p, tl] of tweened) {
    tl.kill();
    give(p);
  }
  for (const f of flights) {
    f.p.el.style.visibility = 'hidden';
    pool.push(f.p);
  }
  flights.length = 0;
}
