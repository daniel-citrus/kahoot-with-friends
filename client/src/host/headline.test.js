import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headline } from './headline.js';

// Run with: npm test

// [name, rank, prevRank, score, gained]
const board = (index, rows, total = 20) => ({
  question: { index, total },
  leaderboard: rows.map(([name, rank, prevRank, score, gained]) => ({ name, rank, prevRank, score, gained })),
});

test('the start: nobody scored, then the first question', () => {
  assert.equal(headline(board(0, [['Ana', 1, 1, 0, 0]])), 'Nobody’s on the board yet');
  assert.equal(headline(board(0, [['Ana', 1, 3, 900, 900], ['Ben', 2, 1, 800, 800]])), 'And they’re off!');
});

test('the front: a new leader, a tie, a close race', () => {
  assert.equal(headline(board(3, [['Ben', 1, 2, 3000, 900], ['Ana', 2, 1, 2800, 0]])), 'Ben takes the lead!');
  assert.equal(headline(board(3, [['Ana', 1, 1, 3000, 500], ['Ben', 2, 2, 3000, 800]])), 'Ana and Ben are tied at the top!');
  assert.equal(headline(board(3, [['Ana', 1, 1, 3000, 500], ['Ben', 2, 2, 2950, 800]])), 'Neck and neck at the front!');
  assert.equal(headline(board(5, [['Ana', 1, 1, 3000, 500], ['Ben', 2, 2, 2950, 800]])), 'Just 50 points between Ana and Ben!');
});

test('the pack: breaking into the top five, big climbs, closing in, moving up', () => {
  const five = (moved) => [['Ana', 1, 1, 9000, 900], ['Ben', 2, 2, 7000, 900], ['Cy', 3, 3, 6000, 900], ['Dee', 4, 4, 5000, 900], moved];
  assert.equal(headline(board(4, five(['Eli', 5, 8, 4800, 1000]))), 'Eli rides into the top five!');
  assert.equal(
    headline(board(3, [['Ana', 1, 1, 9000, 900], ['Cy', 2, 4, 7000, 1000], ['Ben', 3, 2, 6900, 0], ['Dee', 4, 3, 6800, 0]])),
    'Cy gallops up 2 places!',
  );
  assert.equal(headline(board(4, [['Ana', 1, 1, 6000, 0], ['Ben', 2, 2, 5000, 1000]])), 'Ben is closing in on Ana!');
  assert.equal(headline(board(4, [['Ana', 1, 1, 9000, 900], ['Cy', 2, 3, 7000, 1000], ['Ben', 3, 2, 6900, 800]])), 'Cy moves up to 2nd!');
});

test('the leader: pulling away, hanging on, the last chance, holding steady', () => {
  assert.equal(headline(board(3, [['Ana', 1, 1, 9000, 1200], ['Ben', 2, 2, 6000, 600]])), 'Ana pulls away!');
  assert.equal(headline(board(4, [['Ana', 1, 1, 9000, 1200], ['Ben', 2, 2, 6000, 600]])), 'Ana stretches the lead!');
  assert.equal(headline(board(4, [['Ana', 1, 1, 9000, 0], ['Ben', 2, 2, 6000, 200]])), 'Ana hangs on to the lead');
  assert.equal(headline(board(18, [['Ana', 1, 1, 9000, 800], ['Ben', 2, 2, 6000, 800]])), 'Can anyone catch Ana?');
  assert.equal(headline(board(4, [['Ana', 1, 1, 9000, 800], ['Ben', 2, 2, 6000, 800]])), 'Ana is still out in front');
});

test('a runaway leader gets a different line each round', () => {
  const lines = [3, 4, 5, 6, 7].map((i) => headline(board(i, [['Ana', 1, 1, 9000 + i * 1000, 1200], ['Ben', 2, 2, 6000, 600]])));
  lines.forEach((line, i) => i > 0 && assert.notEqual(line, lines[i - 1]));
  const steady = [3, 4, 5, 6].map((i) => headline(board(i, [['Ana', 1, 1, 9000, 800], ['Ben', 2, 2, 6000, 800]])));
  assert.equal(new Set(steady).size, 4);
});
