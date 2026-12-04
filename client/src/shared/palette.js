// Answer colors by option position: A red bow, B sheriff gold, C denim, D melody pink.
// `faded` is the color mixed 30% into paper, for options that turned out wrong.
export const OPTION_COLORS = [
  { tile: 'bg-bow text-paper', fill: 'bg-bow', faded: 'bg-bow-faded', hex: '#d42f48' },
  { tile: 'bg-star text-ink', fill: 'bg-star', faded: 'bg-star-faded', hex: '#ffc93c' },
  { tile: 'bg-denim text-ink', fill: 'bg-denim', faded: 'bg-denim-faded', hex: '#78a6e6' },
  { tile: 'bg-melody text-ink', fill: 'bg-melody', faded: 'bg-melody-faded', hex: '#ff8cc0' },
];

// Primary button; add padding and text size where it's used.
export const BUTTON =
  'inline-flex items-center justify-center rounded-full border-3 border-ink bg-bow font-bold text-paper ' +
  'shadow-[0_5px_0_var(--color-ink)] transition-[translate,box-shadow] duration-75 ' +
  'enabled:active:translate-y-[3px] enabled:active:shadow-pressed ' +
  'disabled:border-ink/30 disabled:bg-ink/8 disabled:text-ink/60 disabled:shadow-none disabled:cursor-not-allowed';

// Secondary button: cream instead of red, for actions next to the main one.
export const QUIET_BUTTON =
  'inline-flex items-center justify-center gap-[0.45em] rounded-full border-3 border-ink bg-paper font-bold text-ink ' +
  'shadow-[0_5px_0_var(--color-ink)] transition-[translate,box-shadow] duration-75 active:translate-y-[3px] active:shadow-pressed';

export const INPUT =
  'w-full rounded-[14px] border-3 border-ink bg-paper px-[0.7em] py-[0.5em] text-2xl font-semibold text-ink focus-visible:outline-offset-2';
