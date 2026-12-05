import gsap from 'gsap';
import { boundsOf } from './bounds.ts';
import * as fx from './fx/layer.ts';
import { PALETTES } from './fx/shapes.ts';
import { buildIdle, flourishGap } from './idle.ts';
import { settle, type Ctx } from './moves.ts';
import { personalityOf, type Personality, type Repertoire } from './personalities.ts';
import { canInterrupt, NO_RESTART, PRIORITY, REACTION_PRIORITY, WAITS_FOR } from './priority.ts';
import { calm, choose, REACTIONS, ROUTINES } from './reactions.ts';
import { getSettings, motionLevel } from './settings.ts';
import type { AnimEvent, Anchor, Bounds, Mood, Placement, Point, ReactionName, Rig, Scale } from './types.ts';

// One character on screen. It runs at most one reaction at a time: a reaction of equal or higher
// priority cuts the current one off, a lower one is ignored (priority.ts). Between reactions it
// idles in its mood, and every reaction ends by easing back to rest, so nobody is left squashed or
// tilted. Everything here is cosmetic: nothing in the game waits on it.

const AMP: Record<Scale, number> = { mini: 0.5, small: 0.75, hero: 1 };
const DENSITY: Record<Scale, number> = { mini: 0.45, small: 0.7, hero: 1 };
// The player list sits just right of the question, so its particles fly up and to the right.
const ARCS: Partial<Record<Placement, readonly [number, number]>> = { rail: [-115, 15] };
const ON_DARK = new Set<Placement>(['rail']);
// These put the character in their own starting spot (offscreen, or off to one side), so they start
// from rest straight away instead of easing back to it first.
const FROM_REST = new Set<ReactionName>(['join', 'podiumEnter', 'newQuestion', 'rideIn']);
// A reaction cut short this soon after starting, by its character being swapped for a new one (a
// remount), is handed to the replacement (director.ts).
const HAND_OVER_MS = 500;

export interface ActorOptions {
  key: string;
  placement: Placement;
  scale: Scale;
  character: string;
  mood: Mood;
}

/** Details for a reaction, taken from the event that asked for it. */
export type PlayDetails = Pick<AnimEvent, 'level' | 'fastest' | 'points' | 'crowd'>;

interface Running {
  tl: gsap.core.Timeline;
  priority: number;
  reaction: ReactionName | 'flourish';
  details: PlayDetails;
  started: number;
}

export class Actor {
  readonly key: string;
  readonly placement: Placement;
  readonly rig: Rig;
  private scale: Scale;
  character = '';
  private p: Personality;
  private bounds: Bounds;
  private origin = ''; // the feet, where squash, tilts and idling pivot
  private mood: Mood;
  private current: Running | null = null;
  private queued: { reaction: ReactionName; details: PlayDetails } | null = null; // waiting for current to finish (WAITS_FOR)
  private idle: gsap.core.Timeline | null = null;
  private flourishCall: gsap.core.Tween | null = null;
  private crownOn = false;
  private crownAnim: gsap.core.Animation | null = null;
  private visible = true;
  private dead = false;
  private lastPicks = new Map<Repertoire, string>();
  private setShadow: ((lift: number, opacity: number) => void) | null = null;
  private lastShadow = -1;

  constructor(rig: Rig, o: ActorOptions) {
    this.rig = rig;
    this.key = o.key;
    this.placement = o.placement;
    this.scale = o.scale;
    this.mood = o.mood;
    this.p = personalityOf(o.character);
    this.bounds = boundsOf(o.character);
    gsap.set(rig.turn, { transformPerspective: 500 });
    if (rig.shadow) {
      const scale = gsap.quickSetter(rig.shadow, 'scale');
      const opacity = gsap.quickSetter(rig.shadow, 'opacity');
      this.setShadow = (lift, alpha) => {
        scale(1 - lift * 0.55);
        opacity(alpha * (1 - lift * 0.75));
      };
    }
    this.applyCharacter(o.character);
    // The rig's elements may have belonged to another character a moment ago (a re-render that
    // swapped who stands on a podium step), so start from a clean pose
    this.resetRig();
    gsap.set(rig.crown, { opacity: 0 });
    this.startIdle();
  }

  /** Plays a reaction, unless something more important is playing. Returns whether it started. */
  play(reaction: ReactionName, details: PlayDetails = {}): boolean {
    if (this.dead) return false;
    const level = motionLevel();
    if (level === 'off') return false;
    const priority = REACTION_PRIORITY[reaction];
    const now = this.current;
    if (now && !canInterrupt(now.priority, priority)) return false;
    if (now?.reaction === reaction && NO_RESTART.has(reaction)) return false;
    if (now && now.reaction !== 'flourish' && WAITS_FOR[reaction]?.has(now.reaction)) {
      this.queued = { reaction, details };
      return true;
    }

    this.queued = null;
    this.stopCurrent();
    this.stopIdle();
    const tl = this.timeline();
    const c = this.context(tl, reaction, details);
    if (FROM_REST.has(reaction)) this.resetRig();
    else if (!this.atRest()) settle(c, 0.1);
    if (level === 'reduced') calm(c, reaction);
    // Floating points would only crowd a tiny character, and its row already shows them
    else REACTIONS[reaction](c, { ...details, points: this.scale === 'mini' ? undefined : details.points, pick: (group) => this.pick(group) });
    this.begin(tl, { tl, priority, reaction, details, started: performance.now() });
    return true;
  }

  /** What to do between reactions. */
  setMood(mood: Mood) {
    if (mood === this.mood) return;
    this.mood = mood;
    if (!this.current || this.current.reaction === 'flourish') this.startIdle();
  }

  /** Puts the crown on (popping it in after `delay` seconds) or takes it off. */
  setCrown(on: boolean, delay = 0) {
    if (on === this.crownOn) return;
    this.crownOn = on;
    const el = this.rig.crown;
    this.crownAnim?.kill(); // including its sparkles, if it hadn't got that far
    gsap.killTweensOf(el);
    const level = this.dead ? 'off' : motionLevel();
    if (level === 'off') {
      gsap.set(el, { opacity: on ? 1 : 0, scale: 1, rotation: 0, yPercent: 0 });
    } else if (!on) {
      this.crownAnim = gsap.to(el, { opacity: 0, scale: 0.6, duration: 0.25 });
    } else if (level === 'reduced') {
      this.crownAnim = gsap.fromTo(el, { opacity: 0, scale: 1, rotation: 0, yPercent: 0 }, { opacity: 1, duration: 0.5, delay });
    } else {
      this.crownAnim = gsap
        .timeline({ delay })
        .fromTo(el, { opacity: 0, scale: 0.2, yPercent: -120, rotation: -25 }, { opacity: 1, scale: 1, yPercent: 0, rotation: 0, duration: 0.55, ease: 'back.out(2.2)' })
        .to(el, { rotation: 8, duration: 0.12, yoyo: true, repeat: 1, ease: 'sine.inOut' })
        .call(() => {
          if (!this.dead) fx.burst(this.point('head'), { shapes: ['sparkle'], colors: PALETTES.gold, count: Math.round(7 * DENSITY[this.scale]), reach: [0.35, 0.7], gravity: 0.1 });
        }, undefined, 0.35);
    }
  }

  /** Drawn bigger or smaller: moves and particles scale to match. */
  setScale(scale: Scale) {
    if (scale === this.scale) return;
    this.scale = scale;
    if (!this.current) this.startIdle();
  }

  setCharacter(id: string) {
    if (id === this.character) return;
    this.applyCharacter(id);
    if (!this.current) this.startIdle();
  }

  /** Off screen (scrolled away, or clipped out of a full list): no idling. */
  setVisible(visible: boolean) {
    if (visible === this.visible) return;
    this.visible = visible;
    if (!visible) this.stopIdle(false);
    else if (!this.current) this.startIdle();
  }

  /** The motion setting changed: drop whatever's playing and start over in the new mode. */
  refreshMotion() {
    this.queued = null;
    this.stopCurrent();
    this.resetRig();
    this.crownAnim?.kill();
    gsap.set(this.rig.crown, { opacity: this.crownOn ? 1 : 0, scale: 1, rotation: 0, yPercent: 0 });
    this.startIdle();
  }

  /** Freezes the character mid-move, or lets it carry on: a paused game holds the opening where it is. */
  hold(on: boolean) {
    this.current?.tl.paused(on);
    this.idle?.paused(on);
    this.flourishCall?.paused(on);
  }

  /** The intensity setting changed: rebuild the idle loop at the new size. */
  restartIdle() {
    if (!this.current) this.startIdle();
  }

  /**
   * Stops everything for good. Returns the reaction that was just starting, if any, so the director
   * can hand it to the character that replaces this one.
   */
  destroy(): { reaction: ReactionName; details: PlayDetails } | null {
    const cut = this.current;
    this.dead = true;
    this.queued = null;
    this.stopCurrent();
    this.idle?.kill();
    this.flourishCall?.kill();
    this.crownAnim?.kill();
    const { idle, move, turn, squash, aura, crown, shadow } = this.rig;
    gsap.killTweensOf([idle, move, turn, squash, aura, crown, shadow].filter(Boolean));
    if (cut && cut.reaction !== 'flourish' && performance.now() - cut.started < HAND_OVER_MS) {
      return { reaction: cut.reaction, details: cut.details };
    }
    return null;
  }

  /** Where on screen part of the character is right now, following it through jumps. */
  point(anchor: Anchor): Point {
    const r = this.rig.root.getBoundingClientRect();
    const dx = (Number(gsap.getProperty(this.rig.move, 'xPercent')) / 100) * r.width;
    const dy = (Number(gsap.getProperty(this.rig.move, 'yPercent')) / 100) * r.height;
    const b = this.bounds;
    const fy = anchor === 'head' ? b.top + 0.1 : anchor === 'feet' ? b.bottom : (b.top + b.bottom) / 2;
    return { x: r.left + r.width / 2 + dx, y: r.top + r.height * fy + dy, size: r.width };
  }

  /** Shrinks and fades the shadow as the character rises. Called every frame by the director. */
  syncShadow() {
    if (!this.setShadow || !this.visible) return;
    const y = Number(gsap.getProperty(this.rig.move, 'yPercent')) + Number(gsap.getProperty(this.rig.idle, 'yPercent'));
    const rise = Math.min(1, Math.max(0, -y / 100));
    const alpha = Number(gsap.getProperty(this.rig.move, 'opacity'));
    const key = Math.round(rise * 500) * 1000 + Math.round(alpha * 500);
    if (key === this.lastShadow) return; // nothing moved since last frame
    this.lastShadow = key;
    this.setShadow(rise, alpha);
  }

  get playing(): ReactionName | 'flourish' | null {
    return this.current?.reaction ?? null;
  }

  // ---------- Inside ----------

  private context(tl: gsap.core.Timeline, reaction: ReactionName | null, details: PlayDetails, flourish = false): Ctx {
    const s = getSettings();
    const medal = reaction === 'place1' ? PALETTES.gold : reaction === 'place2' ? PALETTES.silver : reaction === 'place3' ? PALETTES.bronze : null;
    return {
      tl,
      cursor: 0,
      rig: this.rig,
      p: this.p,
      bounds: this.bounds,
      amp: AMP[this.scale] * s.intensity * (flourish ? 0.6 : 1),
      zest: s.intensity * (flourish ? 0.7 : 1),
      // Idle flourishes throw no particles, so the effects stay special; nor does a character
      // clipped out of sight (the bottom of a full player list), whose particles would float free
      density: flourish || !this.visible ? 0 : DENSITY[this.scale] / Math.sqrt(Math.max(1, details.crowd ?? 1)),
      colors: medal ?? this.p.colors,
      arc: ARCS[this.placement] ?? [-180, 180],
      contrast: ON_DARK.has(this.placement) ? PALETTES.light[0] : PALETTES.dark[0],
      point: (anchor) => this.point(anchor),
      crown: (on) => this.setCrown(on),
    };
  }

  /**
   * A routine's timeline. Each tween takes over its properties from any still running when it
   * starts (a spring still wobbling, the ease back to rest), so an older tween never snaps back in.
   */
  private timeline() {
    return gsap.timeline({ paused: true, defaults: { overwrite: 'auto' } });
  }

  private begin(tl: gsap.core.Timeline, running: Running) {
    tl.eventCallback('onComplete', () => this.finish(tl));
    this.current = running;
    tl.play();
  }

  private finish(tl: gsap.core.Timeline) {
    if (this.current?.tl !== tl) return;
    const flourish = this.current.reaction === 'flourish';
    this.current = null;
    tl.kill();
    if (this.queued) {
      const { reaction, details } = this.queued;
      this.queued = null;
      this.play(reaction, details);
      return;
    }
    this.relax();
    if (flourish) return this.scheduleFlourish();
    this.startIdle();
  }

  private stopCurrent() {
    this.current?.tl.kill();
    this.current = null;
    const { move, turn, squash, aura } = this.rig;
    gsap.killTweensOf([move, turn, squash, aura]); // including a relax still easing back
  }

  private flourish() {
    this.flourishCall = null;
    if (this.dead || this.current || !this.visible || motionLevel() !== 'full') return this.scheduleFlourish();
    const tl = this.timeline();
    ROUTINES[this.pick('flourish')](this.context(tl, null, {}, true));
    this.begin(tl, { tl, priority: PRIORITY.idle, reaction: 'flourish', details: {}, started: performance.now() });
  }

  private scheduleFlourish() {
    this.flourishCall?.kill();
    this.flourishCall = null;
    const gap = flourishGap(this.p, this.mood);
    if (gap !== null && !this.dead && this.visible) this.flourishCall = gsap.delayedCall(gap, () => this.flourish());
  }

  private startIdle() {
    this.stopIdle();
    if (this.dead || !this.visible || motionLevel() !== 'full') return;
    this.idle = buildIdle(this.rig.idle, this.p, this.mood, AMP[this.scale] * getSettings().intensity);
    this.idle?.play();
    this.scheduleFlourish();
  }

  private stopIdle(smooth = true) {
    this.idle?.kill();
    this.idle = null;
    this.flourishCall?.kill();
    this.flourishCall = null;
    gsap.to(this.rig.idle, { xPercent: 0, yPercent: 0, rotation: 0, scaleX: 1, scaleY: 1, duration: smooth ? 0.3 : 0, ease: 'sine.out', overwrite: true });
  }

  /** Eases every layer back to rest after a reaction, in case one didn't end exactly there. */
  private relax() {
    const v = { duration: 0.25, ease: 'power2.out', overwrite: 'auto' as const };
    gsap.to(this.rig.move, { ...v, xPercent: 0, yPercent: 0, opacity: 1 });
    gsap.to(this.rig.turn, { ...v, rotation: '0_short', rotationY: 0, scaleX: 1, onComplete: () => gsap.set(this.rig.turn, { transformOrigin: this.origin }) });
    gsap.to(this.rig.squash, { ...v, scaleX: 1, scaleY: 1 });
    gsap.to(this.rig.aura, { ...v, opacity: 0 });
  }

  private resetRig() {
    const { root, move, turn, squash, aura, idle } = this.rig;
    gsap.killTweensOf([root, move, turn, squash, aura]);
    gsap.set(root, { clearProps: 'transform' }); // back in its place, if it rode off somewhere
    gsap.set(move, { xPercent: 0, yPercent: 0, opacity: 1 });
    gsap.set(turn, { rotation: 0, rotationY: 0, scaleX: 1, transformOrigin: this.origin });
    gsap.set(squash, { scaleX: 1, scaleY: 1 });
    gsap.set(aura, { opacity: 0, scale: 1 });
    gsap.set(idle, { xPercent: 0, yPercent: 0, rotation: 0, scaleX: 1, scaleY: 1 });
  }

  private atRest() {
    const get = (el: HTMLElement, prop: string) => Number(gsap.getProperty(el, prop));
    const { move, turn, squash } = this.rig;
    return (
      Math.abs(get(move, 'xPercent')) < 0.5 &&
      Math.abs(get(move, 'yPercent')) < 0.5 &&
      get(move, 'opacity') > 0.99 &&
      Math.abs(get(turn, 'rotation') % 360) < 0.5 &&
      Math.abs(get(turn, 'rotationY') % 360) < 0.5 &&
      get(turn, 'scaleX') > 0.99 &&
      Math.abs(get(squash, 'scaleX') - 1) < 0.01 &&
      Math.abs(get(squash, 'scaleY') - 1) < 0.01
    );
  }

  private pick(group: Repertoire) {
    const name = choose(this.p, group, this.lastPicks.get(group));
    this.lastPicks.set(group, name);
    return name;
  }

  private applyCharacter(id: string) {
    this.character = id;
    this.p = personalityOf(id);
    this.bounds = boundsOf(id);
    this.origin = `50% ${(this.bounds.bottom * 100).toFixed(1)}%`;
    gsap.set([this.rig.idle, this.rig.turn, this.rig.squash], { transformOrigin: this.origin });
    this.rig.aura.style.setProperty('--aura', this.p.aura);
  }
}
