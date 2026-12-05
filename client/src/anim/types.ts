// Shared vocabulary for the character animation system. See README: "Character animations".

/** Where on screen a character is drawn. Events are aimed at a player's character in one placement. */
export type Placement = 'lobby' | 'opening' | 'rail' | 'board' | 'podium' | 'phone' | 'header' | 'grid' | 'stage';

/** How big the character is drawn, which scales how far it moves and how many particles it throws. */
export type Scale = 'mini' | 'small' | 'hero';

/**
 * What the character does between reactions:
 * still (nothing), calm (barely breathing), lively (idles with the odd flourish), thinking (ponders),
 * waiting (nervous suspense), happy (bouncy, the odd flourish).
 */
export type Mood = 'still' | 'calm' | 'lively' | 'thinking' | 'waiting' | 'happy';

/** One-shot animations, each triggered by something that happened in the game. */
export type ReactionName =
  | 'join'
  | 'select'
  | 'hover'
  | 'gameStart'
  | 'rideIn'
  | 'rideOff'
  | 'newQuestion'
  | 'answerPick'
  | 'answerSubmit'
  | 'timeLow'
  | 'timeUp'
  | 'correct'
  | 'incorrect'
  | 'voted'
  | 'fastest'
  | 'streak2'
  | 'streak3'
  | 'streak5'
  | 'streakLost'
  | 'rankUp'
  | 'rankDown'
  | 'overtake'
  | 'firstPlace'
  | 'roundEnd'
  | 'podiumEnter'
  | 'place1'
  | 'place2'
  | 'place3'
  | 'finale';

/** Something for one player's character to do. Built by cues.ts from game states, or by hand. */
export interface AnimEvent {
  /** Identifies this occurrence; an event whose key was already dispatched is dropped. */
  key?: string;
  /** Whose character: the player id (or any key a character registered with). */
  actor: string;
  at: Placement;
  reaction: ReactionName;
  /** Seconds to wait before playing. */
  delay?: number;
  /** Skip the small random offset that keeps crowds from moving in lockstep (for entrances and sound cues). */
  exact?: boolean;
  /** How nervous, 1-3, for timeLow. */
  level?: number;
  /** Adds the fastest-answer lightning on top of a streak celebration. */
  fastest?: boolean;
  /** Points to float up from the character, for answer reactions. */
  points?: number;
  /** How many characters celebrate at the same moment, so they share the particle budget. */
  crowd?: number;
}

/** Fractions (0-1) of a character picture's square where the character actually is. */
export interface Bounds {
  top: number;
  bottom: number;
  feetLeft: number;
  feetRight: number;
}

export interface Point {
  x: number;
  y: number;
  /** The character's drawn width in pixels, so effects scale with it. */
  size: number;
}

/** The nested elements that make up a character on screen, so moves never fight over one transform. */
export interface Rig {
  /** The character's place on the page. Only riding across the screen moves it, shadow and all (the opening). */
  root: HTMLElement;
  shadow: HTMLElement | null;
  /** Idle loop: breathing, floating, swaying. */
  idle: HTMLElement;
  /** Position: jumps, slides, shakes. Also fades for entrances. */
  move: HTMLElement;
  aura: HTMLElement;
  /** Rotation and facing: tilts, spins, flips. */
  turn: HTMLElement;
  /** Squash and stretch, pivoting on the feet. */
  squash: HTMLElement;
  crown: HTMLElement;
}

export type Anchor = 'head' | 'center' | 'feet';
