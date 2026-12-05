import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHostCues, createPlayerCues, hostTimeLow, openingSchedule, PODIUM_ARRIVALS, type HostPlayer, type HostState, type PlayerState } from './cues.ts';

// Run with: npm test

const player = (id: string, extra: Partial<HostPlayer> = {}): HostPlayer => ({
  id,
  character: `char-${id}`,
  connected: true,
  score: 0,
  answered: false,
  streak: 0,
  result: null,
  ...extra,
});

const host = (phase: string, players: HostPlayer[], extra: Partial<HostState> = {}): HostState => ({
  phase,
  players,
  question: ['intro', 'question', 'reveal', 'leaderboard'].includes(phase) ? { index: 0, type: 'single' } : null,
  leaderboard: null,
  podium: null,
  ...extra,
});

const right = (points = 800, extra = {}) => ({ answered: true, correct: true, points, ...extra });
const wrong = { answered: true, correct: false, points: 0 };
const silent = { answered: false, correct: false, points: 0 };
const reactions = (events: { actor: string; reaction: string }[]) => Object.fromEntries(events.map((e) => [e.actor, e.reaction]));

test('a page opened mid-game comes in quietly', () => {
  const cue = createHostCues();
  assert.deepEqual(cue(null, host('reveal', [player('a', { result: right() })])), []);
});

test('the same state twice makes no events (resent states, reconnects)', () => {
  const cue = createHostCues();
  const lobby = host('lobby', [player('a')]);
  assert.deepEqual(cue(lobby, lobby), []);
  const reveal = host('reveal', [player('a', { result: right() })]);
  assert.deepEqual(cue(reveal, structuredClone(reveal)), []);
});

test('lobby: joining drops in, swapping characters pops', () => {
  const cue = createHostCues();
  const before = host('lobby', [player('a')]);
  const joined = host('lobby', [player('a'), player('b')]);
  const events = cue(before, joined);
  assert.equal(events.length, 1);
  assert.deepEqual({ ...events[0] }, { key: 'join:b', actor: 'b', at: 'lobby', reaction: 'join', exact: true });

  const swapped = host('lobby', [player('a', { character: 'raccoon' }), player('b')]);
  const [swap] = cue(joined, swapped);
  assert.equal(swap.reaction, 'select');
  // Swapping back to the first character is a new event, not a duplicate of the first swap
  const [back] = cue(swapped, joined);
  assert.notEqual(back.key, swap.key);
});

test('question: only players who just locked in hop', () => {
  const cue = createHostCues();
  const open = host('question', [player('a'), player('b')]);
  const one = host('question', [player('a', { answered: true }), player('b')]);
  assert.deepEqual(reactions(cue(open, one)), { a: 'answerSubmit' });
  const both = host('question', [player('a', { answered: true }), player('b', { answered: true })]);
  assert.deepEqual(reactions(cue(one, both)), { b: 'answerSubmit' });
});

test('reveal: each result gets its reaction', () => {
  const cue = createHostCues();
  const open = host('question', [
    player('plain'),
    player('fast'),
    player('two', { streak: 1 }),
    player('five', { streak: 4 }),
    player('lost', { streak: 3 }),
    player('miss'),
    player('late'),
    player('gone', { connected: false }),
  ]);
  const shown = host('reveal', [
    player('plain', { streak: 1, result: right() }),
    player('fast', { streak: 1, result: right(990, { fastest: true }) }),
    player('two', { streak: 2, result: right() }),
    player('five', { streak: 5, result: right(1200, { fastest: true }) }),
    player('lost', { result: wrong }),
    player('miss', { result: wrong }),
    player('late', { result: silent }),
    player('gone', { connected: false, result: silent }),
  ]);
  const events = cue(open, shown);
  assert.deepEqual(reactions(events), {
    plain: 'correct',
    fast: 'fastest',
    two: 'streak2',
    five: 'streak5',
    lost: 'streakLost',
    miss: 'incorrect',
    late: 'timeUp',
  });
  const five = events.find((e) => e.actor === 'five')!;
  assert.equal(five.fastest, true, 'a streak that was also fastest keeps the lightning');
  assert.equal(five.points, 1200);
  // Winners celebrate before the rest react, and share the particle budget
  const latestHappy = Math.max(...events.filter((e) => e.points).map((e) => e.delay!));
  const earliestSad = Math.min(...events.filter((e) => !e.points).map((e) => e.delay!));
  assert.ok(latestHappy < earliestSad);
  assert.equal(five.crowd, 4);
});

test('reveal: polls cheer the voters and nobody else', () => {
  const cue = createHostCues();
  const poll = { index: 0, type: 'poll' };
  const open = host('question', [player('a'), player('b')], { question: poll });
  const shown = host(
    'reveal',
    [player('a', { result: { answered: true, correct: false, points: 0, poll: true } }), player('b', { result: { answered: false, correct: false, points: 0, poll: true } })],
    { question: poll },
  );
  assert.deepEqual(reactions(cue(open, shown)), { a: 'voted' });
});

test('scoreboard: movement, overtakes and the lead', () => {
  const cue = createHostCues();
  const q = (index: number) => ({ question: { index, type: 'single' } });
  const board = (index: number, rows: [string, number, number, number][]) =>
    host('leaderboard', [], { ...q(index), leaderboard: rows.map(([id, rank, prevRank, score]) => ({ id, rank, prevRank, score })) });
  const revealed = host('reveal', [], q(3));
  const later = cue(revealed, board(3, [['lead', 1, 3, 900], ['up', 2, 3, 800], ['down', 3, 1, 700], ['same', 4, 4, 600], ['jump', 5, 7, 500]]), { lead: 0.7 });
  assert.deepEqual(reactions(later), { lead: 'firstPlace', up: 'rankUp', down: 'rankDown', same: 'roundEnd', jump: 'overtake' });
  assert.ok(later.every((e) => e.delay! >= 0.7), 'waits for the slide transition');

  // After the first question everyone was level (ranked by name), so movement means nothing
  const first = cue(host('reveal', [], q(0)), board(0, [['lead', 1, 4, 900], ['b', 2, 1, 600]]));
  assert.deepEqual(reactions(first), { lead: 'firstPlace', b: 'roundEnd' });
});

test('podium: entrances and celebrations timed to the steps, then everyone together', () => {
  const cue = createHostCues();
  const podium = ['gold', 'silver', 'bronze', 'fourth', 'fifth'].map((id, i) => ({ id, rank: i + 1, score: 1000 - i }));
  const events = cue(host('reveal', []), host('podium', [], { podium }), { lead: 0.7 });
  const of = (id: string) => events.filter((e) => e.actor === id).map((e) => [e.reaction, e.delay]);
  assert.deepEqual(of('gold').slice(0, 2), [['podiumEnter', PODIUM_ARRIVALS[0]], ['place1', PODIUM_ARRIVALS[0] + 0.85]]);
  assert.deepEqual(of('bronze')[1], ['place3', PODIUM_ARRIVALS[2] + 0.85]);
  assert.equal(of('fourth')[0][0], 'finale');
  const together = events.filter((e) => e.key!.startsWith('finale:'));
  assert.deepEqual(
    together.map((e) => e.actor),
    ['silver', 'gold', 'bronze', 'fourth', 'fifth'],
    'left to right across the podium, then the rest',
  );
});

test('keys from one game never block the next', () => {
  const cue = createHostCues();
  const lobby = host('lobby', [player('a')]);
  const intro = host('intro', [player('a')]);
  const first = cue(lobby, intro);
  const second = cue(lobby, intro);
  assert.equal(first[0].reaction, 'gameStart');
  assert.notEqual(first[0].key, second[0].key);
});

test('the opening: everyone there rides in and leaps off, the rightmost first, then the first question is just a new question', () => {
  const cue = createHostCues();
  const players = [player('a'), player('b'), player('c', { connected: false })];
  const opening = cue(host('lobby', players), host('opening', players));
  const at = (reaction: string, actor: string) => opening.find((e) => e.reaction === reaction && e.actor === actor)?.delay;
  assert.deepEqual(
    opening.map((e) => `${e.actor} ${e.reaction}`).sort(),
    ['a rideIn', 'a rideOff', 'b rideIn', 'b rideOff'],
  );
  assert.ok(opening.every((e) => e.at === 'opening' && e.exact), 'timed exactly to the screen');
  assert.ok(at('rideIn', 'b')! < at('rideIn', 'a')! && at('rideOff', 'b')! < at('rideOff', 'a')!);
  assert.deepEqual(reactions(cue(host('opening', players), host('intro', players))), { a: 'newQuestion', b: 'newQuestion' });

  const phoneCue = createPlayerCues();
  assert.equal(phoneCue(phone('lobby'), phone('opening'))[0].reaction, 'gameStart');
  assert.equal(phoneCue(phone('opening'), phone('intro'))[0].reaction, 'newQuestion');
});

test('the opening: every rider has stopped (1.2 s after setting off) before its leap, however many', () => {
  for (const n of [1, 2, 8, 16, 40]) {
    for (let i = 0; i < n; i++) {
      const { setOff, leap } = openingSchedule(i, n);
      assert.ok(setOff + 1.2 + 0.25 < leap, `rider ${i} of ${n}`);
    }
  }
});

test('a client that misses the lobby still sees a new game (no keys shared with the last one)', () => {
  const cue = createHostCues();
  const atQuestion = (phase: string, index: number) => host(phase, [player('a', { result: right() })], { question: { index, type: 'single' } });
  const first = cue(atQuestion('question', 0), atQuestion('reveal', 0));
  // Slept through the lobby: straight from the podium to the next game's first question
  cue(atQuestion('reveal', 0), host('podium', [player('a')], { podium: [{ id: 'a', rank: 1, score: 900 }] }));
  const [start] = cue(host('podium', [player('a')]), atQuestion('intro', 0));
  assert.equal(start.reaction, 'gameStart');
  const second = cue(atQuestion('question', 0), atQuestion('reveal', 0));
  assert.notEqual(second[0].key, first[0].key);

  // Or through the podium and the lobby: the question number going back gives it away
  const phoneCue = createPlayerCues();
  const late = phone('reveal', { rank: 1 }, { question: { index: 7, type: 'single' }, result: right() });
  phoneCue(phone('question', {}, { question: { index: 7, type: 'single' } }), late);
  assert.equal(phoneCue(late, phone('intro', {}, { question: { index: 0, type: 'single' } }))[0].reaction, 'gameStart');
});

test('disconnected players sit out the hop at each new question', () => {
  const cue = createHostCues();
  const players = [player('a'), player('b', { connected: false })];
  const events = cue(host('leaderboard', players), host('intro', players, { question: { index: 1, type: 'single' } }));
  assert.deepEqual(reactions(events), { a: 'newQuestion' });
});

test('time running low: only players still thinking, more nervous each step', () => {
  const state = host('question', [player('a'), player('b', { answered: true }), player('c', { connected: false })]);
  assert.deepEqual(
    hostTimeLow(state, 5).map((e) => [e.actor, e.level]),
    [['a', 1]],
  );
  assert.equal(hostTimeLow(state, 1)[0].level, 3);
  assert.deepEqual(hostTimeLow(state, 4), []);
});

const phone = (phase: string, me: Partial<PlayerState['me']> = {}, extra: Partial<PlayerState> = {}): PlayerState => ({
  phase,
  me: { id: 'me', character: 'chick', score: 0, rank: 0, streak: 0, ...me },
  question: ['intro', 'question', 'reveal', 'leaderboard'].includes(phase) ? { index: 2, type: 'single' } : null,
  answer: null,
  result: null,
  ...extra,
});

test('phone: swaps, results, streaks and standings for the player', () => {
  const cue = createPlayerCues();
  assert.deepEqual(cue(null, phone('lobby')), []);
  assert.equal(cue(phone('lobby'), phone('lobby', { character: 'raccoon' }))[0].reaction, 'select');

  const asked = phone('question', { rank: 3, streak: 2 });
  const lostIt = cue(asked, phone('reveal', { rank: 4, streak: 0 }, { result: wrong }));
  assert.equal(lostIt[0].reaction, 'streakLost');
  // The scoreboard compares with the place before the question was scored (3), not the reveal's (4)
  assert.equal(cue(phone('reveal', { rank: 4 }), phone('leaderboard', { rank: 4, score: 10 }))[0].reaction, 'rankDown');

  const hot = cue(phone('question', { streak: 2 }), phone('reveal', { streak: 3 }, { result: right(900, { fastest: true }) }));
  assert.deepEqual([hot[0].reaction, hot[0].fastest], ['streak3', true]);

  const end = cue(phone('leaderboard', { rank: 2 }), phone('podium', { rank: 2 }));
  assert.deepEqual(end.map((e) => e.reaction), ['podiumEnter', 'place2']);
});
