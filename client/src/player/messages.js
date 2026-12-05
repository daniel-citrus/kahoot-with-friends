import { joinWords } from '@lib/questions.js';
import { LETTERS, fmt, ordinal, plural } from '../shared/format.js';

// What the phone says between answers. Returns null when the phone should show the answer controls.
// `badge` is text pinned to the character (a letter, a question number); `mark` is a drawn right or
// wrong mark in the same place.
// Each message shows the player's character too, in a mood (anim/types.ts) for what it does between
// reactions: fidgeting while the answer's locked in, bouncy after getting it right. The leader's
// wears a crown on the scoreboard and the podium.

const INTRO_HINTS = {
  single: 'Read the question on the big screen.',
  multiple: 'Read the question on the big screen. More than one answer can be right.',
  truefalse: 'Read the statement on the big screen. Is it true or false?',
  text: 'Read the question on the big screen. You’ll type the answer.',
  number: 'Read the question on the big screen. You’ll enter a number.',
  order: 'Read the question on the big screen. You’ll put the options in order.',
  poll: 'It’s a poll, so there’s no wrong answer.',
};

const JOINED_LATE = { title: 'You’re in!', body: 'You’ll play from the next question.', mood: 'lively' };

// How each kind of bonus the server awards is named on the phone, given the player after scoring.
const BONUS_LABELS = {
  streak: (me) => ({ label: 'Streak bonus', detail: `${me.streak} right in a row` }),
};

function standing(me, ahead) {
  if (me.rank === 1) return 'You’re in the lead.';
  if (!ahead) return '';
  if (ahead.gap === 0) return `You’re tied with ${ahead.name}.`;
  return `You’re ${ordinal(me.rank)}, ${fmt(ahead.gap)} behind ${ahead.name}.`;
}

// Under the place on the scoreboard, which already says where they are: just who's next to catch
function chase(ahead) {
  if (!ahead) return '';
  if (ahead.gap === 0) return `Tied with ${ahead.name}.`;
  return `${fmt(ahead.gap)} ${ahead.gap === 1 ? 'point' : 'points'} behind ${ahead.name}.`;
}

function answerLine(type, text) {
  if (type === 'multiple') return `The right answers were ${text}.`;
  if (type === 'order') return `The right order was ${text}.`;
  return `The answer was ${text}.`;
}

function lockedIn(q, answer) {
  const base = { title: 'Locked in', body: 'Waiting for everyone else.', mood: 'waiting' };
  switch (q.type) {
    case 'multiple':
      return { ...base, badge: answer.map((i) => LETTERS[i]).join(''), body: `You picked ${joinWords(answer.map((i) => q.options[i]))}.` };
    case 'order':
      return { ...base, badge: answer.map((i) => LETTERS[i]).join(''), body: `Your order: ${answer.map((i) => q.options[i]).join(', ')}.` };
    case 'text':
      return { ...base, body: `You answered “${answer}”.` };
    case 'number':
      return { ...base, big: String(answer) };
    default:
      return { ...base, badge: LETTERS[answer], tone: `locked-${answer}` };
  }
}

function revealMessage({ me, result, answer, question: q }) {
  if (!result) return JOINED_LATE;
  const rankLine = standing(me, result.ahead);
  if (result.poll) {
    const top = result.pollTop ? `Most votes: ${result.pollTop}.` : 'Nobody voted.';
    return result.answered ? { badge: LETTERS[answer], title: 'Thanks for voting', body: top } : { title: 'Time’s up', body: top };
  }
  if (!result.answered) {
    return { mark: 'wrong', title: 'Time’s up', body: `${answerLine(q.type, result.correctAnswer)} ${rankLine}`, tone: 'wrong' };
  }
  if (result.correct) {
    const bonuses = result.bonuses.map((b) => ({ ...(BONUS_LABELS[b.type]?.(me) ?? { label: 'Bonus' }), points: b.points }));
    return { mark: 'right', title: 'Yeehaw!', tally: { base: result.speedPoints, bonuses }, body: rankLine, tone: 'right', mood: 'happy' };
  }
  return { mark: 'wrong', title: 'Not this time', body: `${answerLine(q.type, result.correctAnswer)} ${rankLine}`, tone: 'wrong' };
}

export function messageFor(state) {
  const msg = phaseMessage(state);
  return msg && { character: state.me.character, mood: 'calm', ...msg };
}

function phaseMessage(state) {
  const { phase, me, question: q } = state;
  switch (phase) {
    case 'opening':
      return { title: 'Here we go!', body: `${plural(state.quiz.count, 'question')} coming up. Eyes on the big screen!`, mood: 'lively' };
    case 'intro':
      return { badge: String(q.index + 1), title: 'Get ready', body: INTRO_HINTS[q.type] };
    case 'question':
      return state.answer == null ? null : lockedIn(q, state.answer);
    case 'reveal':
      return revealMessage(state);
    case 'leaderboard':
      if (!me.rank) return JOINED_LATE;
      return {
        big: ordinal(me.rank),
        title: me.rank === 1 ? 'You’re in the lead' : 'Your place',
        mood: me.rank === 1 ? 'happy' : 'calm',
        crown: me.rank === 1,
        body: me.rank === 1 ? 'Everyone else is chasing you.' : chase(state.result?.ahead),
      };
    case 'podium':
      return {
        character: me.character,
        big: ordinal(me.rank),
        title: me.rank === 1 ? 'You won!' : me.rank <= 3 ? 'You made the podium' : 'Good game',
        body: `You finished with ${fmt(me.score)} points.`,
        tone: me.rank <= 3 ? 'gold' : null,
        mood: me.rank <= 3 ? 'happy' : 'lively',
        crown: me.rank === 1,
      };
  }
  return null;
}
