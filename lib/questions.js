// Question types: how each one is stored in quizzes/*.json, checked, played and graded.
// Shared by the server and the setup tool so both agree on the format.

export const TYPES = {
  single: { label: 'Single choice', about: 'one right answer out of 2-4', seconds: 20 },
  multiple: { label: 'Multiple choice', about: 'several right answers; players pick all of them', seconds: 30 },
  truefalse: { label: 'True or false', about: 'a statement that is true or false', seconds: 15 },
  text: { label: 'Type the answer', about: 'players type it; you list the spellings to accept', seconds: 30 },
  number: { label: 'Number guess', about: 'players enter a number; you can allow a margin', seconds: 30 },
  order: { label: 'Put in order', about: '3-4 items players arrange in the right order', seconds: 30 },
  poll: { label: 'Poll', about: 'no right answer and no points; shows how the room voted', seconds: 20 },
};

export const MIN_SECONDS = 5;
export const MAX_SECONDS = 120;
export const MAX_OPTIONS = 4;
export const MAX_TYPED_LENGTH = 60;

export const typeOf = (q) => q.type ?? 'single';
export const secondsFor = (q) => q.time ?? TYPES[typeOf(q)].seconds;

const isText = (s) => typeof s === 'string' && s.trim() !== '';
const isIndex = (i, length) => Number.isInteger(i) && i >= 0 && i < length;
const isOptionList = (answers, min) =>
  Array.isArray(answers) && answers.length >= min && answers.length <= MAX_OPTIONS && answers.every(isText);
const isIndexSet = (list, length) =>
  Array.isArray(list) && list.length > 0 && new Set(list).size === list.length && list.every((i) => isIndex(i, length));

// Why a question can't be played, or null when it's fine.
export function questionProblem(q) {
  if (q == null || typeof q !== 'object') return 'is not a question';
  if (!isText(q.question)) return 'needs "question" text';
  const type = typeOf(q);
  if (!Object.hasOwn(TYPES, type)) return `has unknown type "${q.type}" (use one of: ${Object.keys(TYPES).join(', ')})`;
  if (q.time != null && !(Number.isInteger(q.time) && q.time >= MIN_SECONDS && q.time <= MAX_SECONDS)) {
    return `needs "time" to be a whole number of seconds from ${MIN_SECONDS} to ${MAX_SECONDS}`;
  }
  switch (type) {
    case 'single':
      if (!isOptionList(q.answers, 2)) return 'needs 2-4 "answers"';
      return isIndex(q.correct, q.answers.length) ? null : 'needs "correct": the position of the right answer, counting from 0';
    case 'multiple':
      if (!isOptionList(q.answers, 2)) return 'needs 2-4 "answers"';
      return isIndexSet(q.correct, q.answers.length) ? null : 'needs "correct": a list of the right answers\' positions, counting from 0, like [0, 2]';
    case 'truefalse':
      return typeof q.correct === 'boolean' ? null : 'needs "correct": true or false';
    case 'text':
      return Array.isArray(q.answers) && q.answers.length > 0 && q.answers.every(isText) ? null : 'needs "answers": the spellings to accept';
    case 'number':
      if (!Number.isFinite(q.correct)) return 'needs "correct": a number';
      return q.tolerance == null || (Number.isFinite(q.tolerance) && q.tolerance >= 0) ? null : 'needs "tolerance" to be 0 or more';
    case 'order':
      return isOptionList(q.answers, 3) ? null : 'needs 3-4 "answers", listed in the right order';
    case 'poll':
      return isOptionList(q.answers, 2) ? null : 'needs 2-4 "answers"';
  }
}

export function joinWords(items) {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

// The right answer in words, as in "The answer was …". Polls have none.
export function answerText(q) {
  switch (typeOf(q)) {
    case 'single': return q.answers[q.correct];
    case 'multiple': return joinWords([...q.correct].sort((a, b) => a - b).map((i) => q.answers[i]));
    case 'truefalse': return q.correct ? 'True' : 'False';
    case 'text': return q.answers[0];
    case 'number': return q.tolerance ? `${q.correct} (give or take ${q.tolerance})` : String(q.correct);
    case 'order': return q.answers.join(', ');
    case 'poll': return '';
  }
}

// Lowercase, no accents, punctuation or leading "the/a/an", so "The Pacific!" matches "pacific".
export function normalizeTyped(text) {
  return String(text)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(the|a|an) /, '');
}

export function parseNumber(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  if (typeof input !== 'string') return null;
  const cleaned = input.replace(/[\s,]/g, '').replace(/^−/, '-');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  return Number(cleaned);
}

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// A question as it's played: the options in the order shown, and what counts as right.
// `correct` lists option positions: the right ones, or for "order" the right sequence.
export function playable(q) {
  const type = typeOf(q);
  const base = { type, text: q.question, seconds: secondsFor(q), answerText: answerText(q), options: [], correct: [] };
  switch (type) {
    case 'single': return { ...base, options: q.answers, correct: [q.correct] };
    case 'multiple': return { ...base, options: q.answers, correct: [...q.correct].sort((a, b) => a - b) };
    case 'truefalse': return { ...base, options: ['True', 'False'], correct: [q.correct ? 0 : 1] };
    case 'poll': return { ...base, options: q.answers };
    case 'order': {
      const indexes = q.answers.map((_, i) => i);
      let shown = shuffled(indexes); // shown[k] is the item displayed in position k
      while (shown.every((item, k) => item === k)) shown = shuffled(indexes);
      return { ...base, options: shown.map((i) => q.answers[i]), correct: indexes.map((i) => shown.indexOf(i)) };
    }
    case 'text': return { ...base, accepted: q.answers.map(normalizeTyped), alsoAccepted: q.answers.slice(1) };
    case 'number': return { ...base, value: q.correct, tolerance: q.tolerance ?? 0 };
  }
}

// A player's answer cleaned up for this question, or null if it isn't a valid answer.
export function cleanAnswer(pq, choice) {
  const count = pq.options.length;
  switch (pq.type) {
    case 'single':
    case 'truefalse':
    case 'poll':
      return isIndex(choice, count) ? choice : null;
    case 'multiple':
      return isIndexSet(choice, count) ? [...choice].sort((a, b) => a - b) : null;
    case 'order':
      return isIndexSet(choice, count) && choice.length === count ? [...choice] : null;
    case 'text': {
      const text = typeof choice === 'string' ? choice.trim().slice(0, MAX_TYPED_LENGTH) : '';
      return normalizeTyped(text) ? text : null;
    }
    case 'number':
      return parseNumber(choice);
  }
}

const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export function isRight(pq, answer) {
  switch (pq.type) {
    case 'single':
    case 'truefalse':
      return answer === pq.correct[0];
    case 'multiple':
    case 'order':
      return sameList(answer, pq.correct);
    case 'text':
      return pq.accepted.includes(normalizeTyped(answer));
    case 'number':
      return Math.abs(answer - pq.value) <= pq.tolerance + 1e-9;
    case 'poll':
      return false;
  }
}
