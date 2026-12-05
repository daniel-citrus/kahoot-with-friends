import type { AnimEvent, ReactionName } from './types.ts';

// Turns each new game state into character animations, by comparing it with the state before (the
// same way host/sounds.js picks sounds). Only changes make events, so a resent state, a reconnect
// or a re-render makes none, and a page opened mid-game comes in quietly. Every event also has a
// key naming the game, question and player, which the director plays only once.
//
// These are plain functions of the states the server sends (server.js hostView and playerView),
// with no timers or DOM, so they're unit tested (cues.test.ts).

interface Result {
  answered: boolean;
  correct: boolean;
  points: number;
  poll?: boolean;
  fastest?: boolean;
}

export interface HostPlayer {
  id: string;
  character: string;
  connected: boolean;
  score: number;
  answered: boolean;
  streak?: number;
  result: Result | null;
}

export interface HostState {
  phase: string;
  players: HostPlayer[];
  question: { index: number; type: string } | null;
  leaderboard: { id: string; rank: number; prevRank: number; score: number }[] | null;
  podium: { id: string; rank: number; score: number }[] | null;
}

export interface PlayerState {
  phase: string;
  me: { id: string; character: string; score: number; rank: number; streak: number };
  question: { index: number; type: string } | null;
  answer: unknown;
  result: Result | null;
}

export interface CueOptions {
  /** Seconds a slide transition takes to bring the new screen in; events on it wait that long. */
  lead?: number;
}

// When the podium's characters arrive, matching the steps rising in host/Results.jsx (each step's
// delay plus 0.45 s) and the fanfare in host/sounds.js. Index 0 is first place.
export const PODIUM_ARRIVALS = [2.85, 1.75, 0.75];
const PODIUM_LANDED = 0.85; // after arriving, when each one starts celebrating
const FINALE_AT = 8.4; // everyone celebrates together once the winner's done

/** How a correct answer is celebrated, by how many in a row it makes and whether it was fastest. */
export function celebration(streak: number, fastest: boolean): { reaction: ReactionName; fastest?: boolean } {
  if (streak >= 5) return { reaction: 'streak5', fastest };
  if (streak >= 3) return { reaction: 'streak3', fastest };
  if (streak === 2) return { reaction: 'streak2', fastest };
  return { reaction: fastest ? 'fastest' : 'correct' };
}

/** How a player reacts to an answer's result. `before` is their streak going into the question. */
export function resultReaction(result: Result, streak: number, before: number): { reaction: ReactionName; fastest?: boolean } | null {
  if (result.poll) return result.answered ? { reaction: 'voted' } : null;
  if (!result.answered) return { reaction: 'timeUp' };
  if (result.correct) return celebration(streak, Boolean(result.fastest));
  return { reaction: before >= 2 ? 'streakLost' : 'incorrect' };
}

/** How a player reacts to the scoreboard. After the first question everyone was level, so only the lead counts. */
export function standingReaction(rank: number, prevRank: number, score: number, firstQuestion: boolean): ReactionName {
  if (rank === 1 && score > 0 && (firstQuestion || prevRank !== 1)) return 'firstPlace';
  if (firstQuestion || !prevRank) return 'roundEnd';
  const climbed = prevRank - rank;
  if (climbed >= 2) return 'overtake';
  if (climbed === 1) return 'rankUp';
  if (climbed < 0) return 'rankDown';
  return 'roundEnd';
}

/** When everyone crouches to leap on the opening, so they spring up as "Let's ride!" stamps on half a second later (AT.go in host/Opening.jsx). */
const OPENING_LEAP = 2.5;

/** How long the scoreboard's race runs (RACE_MS in Results.jsx). */
const RACE_SECONDS = 1.1;

/** Spreads `count` start times over at most `span` seconds, `step` apart where there's room. */
const stagger = (i: number, count: number, step: number, span: number) => i * Math.min(step, span / Math.max(1, count - 1));

/**
 * When each of the opening's riders (host/Opening.jsx) sets off to ride in, and when it leaps and rides
 * off, in seconds. Rider 0 is on the left. The rightmost goes first both times, so nobody runs
 * through anyone. Riding in takes 1.2 s, so even the last rider has stopped before its leap
 * (rideIn and rideOff in reactions.ts).
 */
export function openingSchedule(i: number, n: number) {
  const order = n - 1 - i;
  return { setOff: 0.55 + stagger(order, n, 0.09, 0.5), leap: OPENING_LEAP + stagger(order, n, 0.03, 0.25) };
}

type Screen = { phase: string; question: { index: number } | null };

const sameScreen = (a: Screen, b: Screen) => a.phase === b.phase && a.question?.index === b.question?.index;

/**
 * Whether `next` is the first screen of a new game: straight after the lobby or the podium, or with
 * the question number gone back (a phone that slept through the end of one game and the lobby).
 */
const startsGame = (prev: Screen, next: Screen) =>
  next.phase !== 'lobby' &&
  next.phase !== 'podium' &&
  (prev.phase === 'lobby' || prev.phase === 'podium' || (next.question?.index ?? 0) < (prev.question?.index ?? 0));

// How nervous characters get as the clock runs out: a twitch at 5 seconds, sweating by 1.
const NERVES: Record<number, number> = { 5: 1, 3: 2, 1: 3 };

/** As the question's clock reaches `seconds` left: everyone still thinking gets nervous. */
export function hostTimeLow(state: HostState, seconds: number): AnimEvent[] {
  const level = NERVES[seconds];
  if (!level) return [];
  return state.players.filter((p) => p.connected && !p.answered).map((p) => ({ actor: p.id, at: 'rail', reaction: 'timeLow', level }));
}

/** As the clock reaches `seconds` left on a player's phone, before they've answered. */
export function playerTimeLow(me: { id: string }, seconds: number): AnimEvent[] {
  const level = NERVES[seconds];
  return level ? [{ actor: me.id, at: 'header', reaction: 'timeLow', level }] : [];
}

/** Cues for the big screen. Keeps a game count so keys from one game never block the next. */
export function createHostCues() {
  let game = 0;
  let swaps = 0;

  return function cue(prev: HostState | null, next: HostState, { lead = 0 }: CueOptions = {}): AnimEvent[] {
    if (!prev) return [];
    const events: AnimEvent[] = [];
    const q = next.question?.index ?? -1;

    if (prev.phase === 'lobby' && next.phase === 'lobby') {
      const before = new Map(prev.players.map((p) => [p.id, p]));
      for (const p of next.players) {
        const old = before.get(p.id);
        if (!old) events.push({ key: `join:${p.id}`, actor: p.id, at: 'lobby', reaction: 'join', exact: true });
        else if (old.character !== p.character) events.push({ key: `select:${p.id}:${++swaps}`, actor: p.id, at: 'lobby', reaction: 'select' });
      }
      return events;
    }

    if (sameScreen(prev, next)) {
      // Rows light up as players lock in
      if (next.phase === 'question') {
        const before = new Map(prev.players.map((p) => [p.id, p.answered]));
        for (const p of next.players) {
          if (p.answered && before.get(p.id) === false) {
            events.push({ key: `answered:${game}:${q}:${p.id}`, actor: p.id, at: 'rail', reaction: 'answerSubmit' });
          }
        }
      }
      return events;
    }

    const starting = startsGame(prev, next);
    if (starting) game++;
    const key = (what: string, id: string) => `${what}:${game}:${q}:${id}`;

    switch (next.phase) {
      case 'opening': {
        // Timed to the opening's own animations, which start with the slide, so no lead here
        const here = next.players.filter((p) => p.connected);
        const crowd = here.length;
        here.forEach((p, i) => {
          const { setOff, leap } = openingSchedule(i, crowd);
          events.push(
            { key: key('rideIn', p.id), actor: p.id, at: 'opening', reaction: 'rideIn', delay: setOff, exact: true, crowd },
            { key: key('rideOff', p.id), actor: p.id, at: 'opening', reaction: 'rideOff', delay: leap, exact: true, crowd },
          );
        });
        break;
      }
      case 'intro': {
        const reaction: ReactionName = starting ? 'gameStart' : 'newQuestion';
        const here = next.players.filter((p) => p.connected);
        const n = here.length;
        here.forEach((p, i) => {
          events.push({ key: key(reaction, p.id), actor: p.id, at: 'rail', reaction, delay: lead + stagger(i, n, 0.07, 0.9) });
        });
        break;
      }
      case 'reveal': {
        const streakBefore = new Map(prev.players.map((p) => [p.id, p.streak ?? 0]));
        const reactions = next.players
          .filter((p) => p.result && (p.connected || p.result.answered))
          .map((p) => ({ p, r: resultReaction(p.result!, p.streak ?? 0, streakBefore.get(p.id) ?? 0) }))
          .filter((x): x is { p: HostPlayer; r: NonNullable<ReturnType<typeof resultReaction>> } => x.r !== null);
        // Everyone who got it right celebrates first, then the rest take it in
        const happy = reactions.filter((x) => x.p.result!.correct || x.r.reaction === 'voted');
        const sad = reactions.filter((x) => !happy.includes(x));
        happy.forEach(({ p, r }, i) => {
          events.push({
            key: key('result', p.id),
            actor: p.id,
            at: 'rail',
            ...r,
            points: p.result!.correct ? p.result!.points : undefined,
            crowd: happy.length,
            delay: 0.05 + stagger(i, happy.length, 0.06, 0.6),
          });
        });
        sad.forEach(({ p, r }, i) => {
          events.push({ key: key('result', p.id), actor: p.id, at: 'rail', ...r, crowd: sad.length, delay: 0.45 + stagger(i, sad.length, 0.05, 0.5) });
        });
        break;
      }
      case 'leaderboard': {
        const first = q === 0;
        const rows = next.leaderboard ?? [];
        // As the runners arrive: the race starts once the rows are in, after the slide transition
        // or as they rise in without one, and runs RACE_SECONDS (Results.jsx)
        const arrive = (lead ? lead + 0.05 : 0.6) + RACE_SECONDS;
        rows.forEach((p, i) => {
          events.push({
            key: key('board', p.id),
            actor: p.id,
            at: 'board',
            reaction: standingReaction(p.rank, p.prevRank, p.score, first),
            delay: arrive + i * 0.06,
          });
        });
        break;
      }
      case 'podium': {
        // Timed to the steps and the fanfare, which start with the slide, so no lead here
        const rows = next.podium ?? [];
        const medalists = rows.slice(0, 3);
        medalists.forEach((p, i) => {
          const arrive = PODIUM_ARRIVALS[i];
          events.push({ key: key('enter', p.id), actor: p.id, at: 'podium', reaction: 'podiumEnter', delay: arrive, exact: true });
          events.push({ key: key('place', p.id), actor: p.id, at: 'podium', reaction: `place${i + 1}` as ReactionName, delay: arrive + PODIUM_LANDED, exact: true });
        });
        // The rest of the field cheers as their names come up, then everyone dances together,
        // left to right across the podium
        const others = rows.slice(3);
        others.forEach((p, i) => {
          events.push({ key: key('cheer', p.id), actor: p.id, at: 'podium', reaction: 'finale', delay: 3.6 + i * 0.12, crowd: others.length });
        });
        const leftToRight = [medalists[1], medalists[0], medalists[2], ...others].filter(Boolean);
        leftToRight.forEach((p, i) => {
          events.push({ key: key('finale', p.id), actor: p.id, at: 'podium', reaction: 'finale', delay: FINALE_AT + i * 0.15, crowd: leftToRight.length });
        });
        break;
      }
    }
    return events;
  };
}

/** Cues for a player's phone: their own character's reactions. */
export function createPlayerCues() {
  let game = 0;
  let rankBefore = 0; // their place before this question was scored

  return function cue(prev: PlayerState | null, next: PlayerState): AnimEvent[] {
    if (!prev) return [];
    const me = next.me;
    const q = next.question?.index ?? -1;
    const at = 'phone';

    if (prev.phase === 'lobby' && next.phase === 'lobby') {
      return prev.me.character !== me.character ? [{ actor: me.id, at, reaction: 'select' }] : [];
    }
    if (sameScreen(prev, next)) return [];
    const starting = startsGame(prev, next);
    if (starting) game++;
    const key = (what: string) => `${what}:${game}:${q}:${me.id}`;

    switch (next.phase) {
      case 'opening':
        // Leaping with their character on the big screen
        return [{ key: key('opening'), actor: me.id, at, reaction: 'gameStart', delay: OPENING_LEAP }];
      case 'intro':
        return [{ key: key('intro'), actor: me.id, at, reaction: starting ? 'gameStart' : 'newQuestion', delay: 0.15 }];
      case 'reveal': {
        rankBefore = prev.me.rank;
        if (!next.result) return [];
        const r = resultReaction(next.result, me.streak, prev.me.streak);
        return r ? [{ key: key('result'), actor: me.id, at, ...r, delay: 0.25 }] : [];
      }
      case 'leaderboard': {
        if (!me.rank) return [];
        return [{ key: key('board'), actor: me.id, at, reaction: standingReaction(me.rank, rankBefore, me.score, q === 0), delay: 0.25 }];
      }
      case 'podium': {
        if (!me.rank) return [];
        const place = me.rank <= 3 ? (`place${me.rank}` as ReactionName) : 'finale';
        return [
          { key: key('enter'), actor: me.id, at, reaction: 'podiumEnter', delay: 0.3, exact: true },
          { key: key('place'), actor: me.id, at, reaction: place, delay: 1.15, exact: true },
        ];
      }
    }
    return [];
  };
}
