import type { ReactionName } from './types.ts';

// Which animations may cut off which. A reaction interrupts one of equal or lower priority; a lower
// one arriving while a higher one plays is dropped. Idle loops (priority 0) yield to everything.
export const PRIORITY = {
  idle: 0,
  interaction: 1,
  leaderboard: 2,
  answer: 3,
  achievement: 4,
  finale: 5,
} as const;

export const REACTION_PRIORITY: Record<ReactionName, number> = {
  hover: PRIORITY.interaction,
  select: PRIORITY.interaction,
  join: PRIORITY.interaction,
  gameStart: PRIORITY.interaction,
  rideIn: PRIORITY.interaction,
  rideOff: PRIORITY.interaction,
  newQuestion: PRIORITY.interaction,
  answerPick: PRIORITY.interaction,
  answerSubmit: PRIORITY.interaction,
  timeLow: PRIORITY.interaction,
  roundEnd: PRIORITY.leaderboard,
  rankUp: PRIORITY.leaderboard,
  rankDown: PRIORITY.leaderboard,
  overtake: PRIORITY.leaderboard,
  correct: PRIORITY.answer,
  incorrect: PRIORITY.answer,
  voted: PRIORITY.answer,
  timeUp: PRIORITY.answer,
  streakLost: PRIORITY.answer,
  fastest: PRIORITY.achievement,
  streak2: PRIORITY.achievement,
  streak3: PRIORITY.achievement,
  streak5: PRIORITY.achievement,
  firstPlace: PRIORITY.achievement,
  podiumEnter: PRIORITY.finale,
  place1: PRIORITY.finale,
  place2: PRIORITY.finale,
  place3: PRIORITY.finale,
  finale: PRIORITY.finale,
};

/** Whether a reaction of priority `next` may start while one of priority `current` (or nothing) plays. */
export const canInterrupt = (current: number | null, next: number) => current === null || next >= current;

/** Reactions that would look silly restarting while they already play (a second hover mid-wiggle). */
export const NO_RESTART = new Set<ReactionName>(['hover', 'answerPick']);

/** Reactions about something going wrong, which get a gentler reduced-motion version. */
export const SETBACKS = new Set<ReactionName>(['incorrect', 'timeUp', 'streakLost', 'rankDown']);

/**
 * Reactions that wait for these to finish instead of cutting them off: podium celebrations let each
 * entrance land, the closing dance lets the winner finish theirs, and a swap lets a drop-in land.
 */
export const WAITS_FOR: Partial<Record<ReactionName, ReadonlySet<ReactionName>>> = {
  select: new Set(['join']),
  place1: new Set(['podiumEnter']),
  place2: new Set(['podiumEnter']),
  place3: new Set(['podiumEnter']),
  finale: new Set(['podiumEnter', 'place1', 'place2', 'place3']),
};
