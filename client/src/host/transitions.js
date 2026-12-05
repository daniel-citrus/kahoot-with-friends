import { prefersReducedMotion } from '../shared/hooks.js';

// The ways one slide hands over to the next, drawn in styles.css: smooth, continuous wipes. Each
// new slide gets one at random, never the same one twice in a row.
const TRANSITIONS = ['iris', 'doors', 'push', 'sweep'];
let last = null;

// Which slide a state shows. A question is one slide from its intro to its answer, so the
// timer and the reveal happen in place; everything else is a slide of its own.
export function slideOf(state) {
  return state.question && ['intro', 'question', 'reveal'].includes(state.phase) ? `question-${state.question.index}` : state.phase;
}

// Whether slides change with a transition. When they do, the transition brings each slide in, so
// the screens skip their own entrance animations.
export const transitionsOn = () => Boolean(document.startViewTransition) && !prefersReducedMotion();

// Runs `update` (which must render synchronously) inside a view transition. The browser takes a
// picture of the old slide first, so `update` runs a frame later; without transitions it runs
// straight away.
export function changeSlide(update) {
  if (!transitionsOn()) return update();
  const choices = TRANSITIONS.filter((t) => t !== last);
  last = choices[Math.floor(Math.random() * choices.length)];
  run(last, update);
}

// Within a question the screen changes in place (the countdown opening the answers, the answers
// closing on the reveal): the question card glides to its new place while the rest fades over.
export function changeInPlace(update) {
  if (!transitionsOn()) return update();
  run('morph', update);
}

function run(name, update) {
  document.documentElement.dataset.transition = name;
  // Rejects when the transition is skipped (a hidden tab, or another slide arriving first); `update` still runs
  document.startViewTransition(update).ready.catch(() => {});
}
