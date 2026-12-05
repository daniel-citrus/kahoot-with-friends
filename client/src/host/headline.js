import { fmt, ordinal } from '../shared/format.js';

// The scoreboard's headline: the story of the round, in place of a plain title. Each kind of story
// has a few ways of saying it, taken in turn from one question to the next, so a runaway leader
// doesn't get the same line every round.
const LINES = {
  newLead: ['{a} takes the lead!', '{a} grabs the lead!', 'New leader: {a}!'],
  tied: ['{a} and {b} are tied at the top!'],
  neck: ['Neck and neck at the front!', '{a} and {b} are neck and neck!', 'Just {gap} points between {a} and {b}!'],
  topFive: ['{c} rides into the top five!', '{c} breaks into the top five!'],
  climb: ['{c} gallops up {n} places!', '{c} charges up {n} places!', '{c} storms up {n} places!'],
  closing: ['{b} is closing in on {a}!', '{b} is hot on {a}’s heels!'],
  moveUp: ['{c} moves up to {place}!', '{c} climbs to {place}!'],
  pullAway: ['{a} pulls away!', '{a} stretches the lead!', '{a} is running away with it!'],
  hangsOn: ['{a} hangs on to the lead', '{a} holds on at the top'],
  lastChance: ['Can anyone catch {a}?'],
  steady: ['{a} is still out in front', '{a} leads the pack', '{a} holds the lead', 'Can anyone catch {a}?'],
};

// How many points one runner has to gain on another for it to count as closing in or pulling away
const SURGE = 300;

// `leaderboard` is the top five, each with rank, prevRank, score and gained (this question's points)
export function headline({ leaderboard: rows, question }) {
  const [a, b] = rows;
  const say = (kind, words) => {
    const lines = LINES[kind];
    return lines[question.index % lines.length].replace(/\{(\w+)\}/g, (_, key) => words[key]);
  };
  if (!a || a.score === 0) return 'Nobody’s on the board yet';
  if (question.index === 0) return 'And they’re off!';
  const names = { a: a.name, b: b?.name };
  if (a.prevRank !== 1) return say('newLead', names);
  if (b) {
    const gap = a.score - b.score;
    if (gap === 0) return say('tied', names);
    if (gap <= Math.max(100, a.score * 0.03)) return say('neck', { ...names, gap: fmt(gap) });
  }

  // Then the pack behind the leader: big moves first
  const moves = rows.map((p) => ({ p, up: p.prevRank - p.rank })).filter((m) => m.up > 0);
  const entered = rows.length === 5 && moves.find((m) => m.p.prevRank > 5);
  if (entered) return say('topFive', { c: entered.p.name });
  const big = moves.filter((m) => m.up >= 2).sort((x, y) => y.up - x.up)[0];
  if (big) return say('climb', { c: big.p.name, n: big.up });
  if (b) {
    const gained = b.gained - a.gained;
    const gapBefore = a.score - a.gained - (b.score - b.gained);
    if (gained >= SURGE && gained >= gapBefore / 4) return say('closing', names);
  }
  const podium = moves.find((m) => m.p.rank <= 3);
  if (podium) return say('moveUp', { c: podium.p.name, place: ordinal(podium.p.rank) });

  // Otherwise, the leader
  if (b && a.gained - b.gained >= SURGE) return say('pullAway', names);
  if (a.gained === 0) return say('hangsOn', names);
  if (question.index === question.total - 2) return say('lastChance', names);
  return say('steady', names);
}
