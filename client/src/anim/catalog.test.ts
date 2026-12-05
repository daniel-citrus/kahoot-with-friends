import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS } from '../../../lib/characters.js';
import { boundsOf, DEFAULT_BOUNDS } from './bounds.ts';
import { DEFAULT, PERSONALITIES, personalityOf, type Repertoire } from './personalities.ts';
import { canInterrupt, PRIORITY, REACTION_PRIORITY, WAITS_FOR } from './priority.ts';
import { setRandomSource } from './random.ts';
import { choose, REACTIONS, repertoire, ROUTINES } from './reactions.ts';

// Run with: npm test

const GROUPS: Repertoire[] = ['celebrate', 'dance', 'setback', 'hover', 'flourish'];

test('every character in the game has its own personality and measured bounds', () => {
  for (const { id } of CHARACTERS) {
    assert.notEqual(personalityOf(id), DEFAULT, `${id} has no personality`);
    assert.notEqual(boundsOf(id), DEFAULT_BOUNDS, `${id} has no measured bounds`);
  }
  assert.equal(personalityOf('someone-new'), DEFAULT, 'new pictures fall back to the default');
});

test('every routine a character might pick exists', () => {
  for (const [id, p] of [...Object.entries(PERSONALITIES), ['default', DEFAULT] as const]) {
    for (const group of GROUPS) {
      for (const name of repertoire(p, group)) assert.ok(ROUTINES[name], `${id}: ${group} routine "${name}" is missing`);
    }
  }
});

test('every reaction has a routine and a priority', () => {
  for (const reaction of Object.keys(REACTION_PRIORITY)) {
    assert.equal(typeof REACTIONS[reaction as keyof typeof REACTIONS], 'function', reaction);
  }
  assert.deepEqual(Object.keys(REACTIONS).sort(), Object.keys(REACTION_PRIORITY).sort());
});

test('priorities: the finale beats achievements beats answers beats the scoreboard beats taps beats idling', () => {
  const order = [PRIORITY.finale, PRIORITY.achievement, PRIORITY.answer, PRIORITY.leaderboard, PRIORITY.interaction, PRIORITY.idle];
  assert.deepEqual([...order].sort((a, b) => b - a), order);
  assert.equal(REACTION_PRIORITY.place1, PRIORITY.finale);
  assert.equal(REACTION_PRIORITY.streak5, PRIORITY.achievement);
  assert.equal(REACTION_PRIORITY.incorrect, PRIORITY.answer);
  assert.equal(REACTION_PRIORITY.overtake, PRIORITY.leaderboard);
  assert.equal(REACTION_PRIORITY.hover, PRIORITY.interaction);
  assert.ok(canInterrupt(null, PRIORITY.idle), 'anything starts when nothing plays');
  assert.ok(canInterrupt(PRIORITY.answer, PRIORITY.answer), 'equal priority takes over');
  assert.ok(canInterrupt(PRIORITY.answer, PRIORITY.finale));
  assert.ok(!canInterrupt(PRIORITY.finale, PRIORITY.interaction), 'a hover never cuts off the podium');
});

test('podium celebrations wait for the entrance, and the closing dance for the winner', () => {
  for (const [reaction, waits] of Object.entries(WAITS_FOR)) {
    assert.ok(REACTION_PRIORITY[reaction as keyof typeof REACTION_PRIORITY] !== undefined, reaction);
    for (const other of waits!) assert.ok(REACTION_PRIORITY[other] !== undefined, `${reaction} waits for unknown ${other}`);
  }
  assert.ok(WAITS_FOR.place1?.has('podiumEnter'));
  assert.ok(WAITS_FOR.finale?.has('place1'));
});

test('characters behave differently', () => {
  const configs = Object.values(PERSONALITIES).map((p) => JSON.stringify(p));
  assert.equal(new Set(configs).size, configs.length, 'no two personalities are identical');
  assert.ok(PERSONALITIES.jellyfish.float > PERSONALITIES.chick.float, 'the jellyfish drifts, the chick does not');
  assert.ok(repertoire(PERSONALITIES['acorn-fox'], 'celebrate').length > 1, 'shared celebrations stay available');
});

test('picks vary: never the same routine twice in a row when there is a choice', () => {
  let i = 0;
  setRandomSource(() => (i++ * 0.37) % 1);
  try {
    let last: string | undefined;
    for (let n = 0; n < 40; n++) {
      const next = choose(PERSONALITIES['acorn-fox'], 'celebrate', last);
      assert.notEqual(next, last);
      last = next;
    }
  } finally {
    setRandomSource();
  }
});
