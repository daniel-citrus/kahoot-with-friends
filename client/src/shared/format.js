export const LETTERS = ['A', 'B', 'C', 'D'];

export const fmt = (n) => n.toLocaleString();
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function ordinal(n) {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  return n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
}

// The next thing that happens, for countdowns: "Scoreboard in 5".
export function nextStep(state) {
  switch (state.phase) {
    case 'opening': return 'First question in';
    case 'intro': return 'Answers open in';
    case 'question': return 'Time left';
    case 'reveal': return state.isLast ? 'Final results in' : 'Scoreboard in';
    case 'leaderboard': return 'Next question in';
    default: return null;
  }
}
