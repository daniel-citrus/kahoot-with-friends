import { prefersReducedMotion } from '../shared/hooks.js';

// The ways one slide hands over to the next, drawn in styles.css. Each new slide gets one at
// random, never the same one twice in a row.
const TRANSITIONS = ['iris', 'doors', 'push', 'drop', 'flip', 'sweep'];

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
  const root = document.documentElement;
  const choices = TRANSITIONS.filter((t) => t !== root.dataset.transition);
  root.dataset.transition = choices[Math.floor(Math.random() * choices.length)];
  // Rejects when the transition is skipped (a hidden tab, or another slide arriving first); `update` still runs
  document.startViewTransition(update).ready.catch(() => {});
}
