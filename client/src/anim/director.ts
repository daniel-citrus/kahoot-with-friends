import gsap from 'gsap';
import type { Actor, PlayDetails } from './actor.ts';
import { clearEffects, setQuality } from './fx/layer.ts';
import { getSettings, subscribeSettings } from './settings.ts';
import type { AnimEvent, Placement, ReactionName } from './types.ts';

// Hands events to the characters on screen. Characters register as they mount; events name a
// player and a placement, and the director finds that player's character there. An event can
// arrive before its character exists (a slide still changing), so undelivered events wait a moment
// for it. Events with a key play once: the same key again (a resent state, a reconnect) is dropped.

const WAIT_MS = 2500; // how long an event waits for its character to appear
const SEEN_LIMIT = 600;
const JITTER = 0.12; // seconds of random offset, so a crowd never moves in lockstep

const actors = new Set<Actor>();
const pending: { event: AnimEvent; until: number }[] = [];
const waiting = new Set<{ at: Placement; call: gsap.core.Tween }>(); // events still sitting out their delay
const held = new Set<Placement>();
const seen = new Set<string>();
const listeners = new Set<(entry: PlayLog) => void>();

/** A record of each reaction asked for, for the playground's log. */
export interface PlayLog {
  actor: string;
  at: Placement;
  reaction: ReactionName;
  started: boolean;
  /** Accepted, but waiting for the reaction playing to finish first (WAITS_FOR in priority.ts). */
  queued: boolean;
  /** What it interrupted, waited for, or was blocked by. */
  other: string | null;
}

// ---------- Characters ----------

let observer: IntersectionObserver | null = null;
const byElement = new WeakMap<Element, Actor>();

function watch(actor: Actor) {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) byElement.get(entry.target)?.setVisible(entry.isIntersecting);
    },
    { rootMargin: '60px' },
  );
  byElement.set(actor.rig.root, actor);
  observer.observe(actor.rig.root);
}

/** Adds a character; returns the function that removes it again. */
export function register(actor: Actor) {
  actors.add(actor);
  watch(actor);
  startTicker();
  deliverPending(); // straight away, so an entrance hides the character before the first paint
  return () => {
    actors.delete(actor);
    observer?.unobserve(actor.rig.root);
    const cut = actor.destroy();
    // A remount (React's dev double-mount, a re-keyed list) shouldn't swallow an entrance
    if (cut) pending.push({ event: { actor: actor.key, at: actor.placement, reaction: cut.reaction, exact: true, ...cut.details }, until: performance.now() + 300 });
  };
}

function find(key: string, at: Placement) {
  return [...actors].filter((a) => a.key === key && a.placement === at);
}

/** Every character registered in a placement (for the playground and group moments). */
export const actorsAt = (at: Placement) => [...actors].filter((a) => a.placement === at);

// ---------- Events ----------

/** Plays events, each after its delay, skipping keys already played. */
export function dispatch(events: AnimEvent[]) {
  for (const event of events) {
    if (event.key) {
      if (seen.has(event.key)) continue;
      seen.add(event.key);
      if (seen.size > SEEN_LIMIT) seen.delete(seen.values().next().value!);
    }
    const delay = (event.delay ?? 0) + (event.exact ? 0 : Math.random() * JITTER);
    if (delay > 0) wait(event, delay);
    else deliver(event);
  }
}

function wait(event: AnimEvent, delay: number) {
  const timer = {
    at: event.at,
    call: gsap.delayedCall(delay, () => {
      waiting.delete(timer);
      deliver(event);
    }),
  };
  if (held.has(event.at)) timer.call.pause();
  waiting.add(timer);
}

/**
 * Holds every character in a placement where it is, along with the events still waiting to play
 * there, or lets them carry on: a paused game freezes the opening mid-scene.
 */
export function hold(at: Placement, on: boolean) {
  if (on) held.add(at);
  else held.delete(at);
  for (const t of waiting) if (t.at === at) t.call.paused(on);
  for (const a of actorsAt(at)) a.hold(on);
}

/** Plays a reaction on one player's character right now, with no key. Returns whether it started. */
export function play(actor: string, at: Placement, reaction: ReactionName, details: PlayDetails = {}) {
  const targets = find(actor, at);
  return targets.map((a) => attempt(a, reaction, details)).some(Boolean);
}

function deliver(event: AnimEvent) {
  const targets = find(event.actor, event.at);
  if (targets.length === 0) {
    pending.push({ event, until: performance.now() + WAIT_MS });
    return;
  }
  for (const a of targets) attempt(a, event.reaction, event);
}

function attempt(a: Actor, reaction: ReactionName, details: PlayDetails) {
  const before = a.playing;
  const started = a.play(reaction, details);
  if (listeners.size) {
    const entry: PlayLog = { actor: a.key, at: a.placement, reaction, started, queued: started && a.playing !== reaction, other: before };
    listeners.forEach((listener) => listener(entry));
  }
  return started;
}

function deliverPending() {
  const now = performance.now();
  for (let i = pending.length - 1; i >= 0; i--) {
    const { event, until } = pending[i];
    if (until < now) {
      pending.splice(i, 1);
      continue;
    }
    const targets = find(event.actor, event.at);
    if (targets.length === 0) continue;
    pending.splice(i, 1);
    for (const a of targets) attempt(a, event.reaction, event);
  }
}

export function subscribePlays(listener: (entry: PlayLog) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Forgets which events already played (the playground replays the same simulated ones). */
export function forgetPlayed() {
  seen.clear();
  pending.length = 0;
}

// ---------- Every frame ----------

// Shadows follow their characters, and a long run of slow frames (an old laptop driving a TV)
// halves the particle budget until things recover.
let ticking = false;
let slowFor = 0;
let fastFor = 0;
let quality = 1;

function tick(_time: number, deltaMs: number) {
  if (actors.size === 0) return stopTicker(); // nothing on screen to follow
  for (const a of actors) a.syncShadow();
  if (deltaMs > 200) return; // a hidden tab or a stall, not a slow frame rate
  if (deltaMs > 26) {
    slowFor += deltaMs;
    fastFor = 0;
  } else {
    fastFor += deltaMs;
    slowFor = Math.max(0, slowFor - deltaMs / 2);
  }
  if (quality === 1 && slowFor > 1500) setQualityLevel(0.5);
  else if (quality < 1 && fastFor > 8000) setQualityLevel(1);
}

function setQualityLevel(q: number) {
  quality = q;
  slowFor = 0;
  fastFor = 0;
  setQuality(q);
}

function startTicker() {
  if (ticking || getSettings().level === 'off') return;
  ticking = true;
  gsap.ticker.add(tick);
}

function stopTicker() {
  ticking = false;
  gsap.ticker.remove(tick);
}

// ---------- Settings ----------

let level = getSettings().level;
let intensity = getSettings().intensity;
subscribeSettings(() => {
  const s = getSettings();
  gsap.globalTimeline.timeScale(s.speed);
  if (s.level !== level) {
    level = s.level;
    if (level !== 'full') clearEffects();
    if (level === 'off') stopTicker();
    else if (actors.size) startTicker();
    actors.forEach((a) => a.refreshMotion());
  } else if (s.intensity !== intensity) {
    intensity = s.intensity;
    actors.forEach((a) => a.restartIdle());
  }
});
