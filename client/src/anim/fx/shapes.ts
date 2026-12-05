// The particle shapes, as one hidden SVG sprite that every particle points into with <use>. Drawn
// on a 24×24 grid with the same brown outline as the game's stickers; the fill follows `color`.

export type Shape =
  | 'star'
  | 'sparkle'
  | 'heart'
  | 'flower'
  | 'cloud'
  | 'bubble'
  | 'note'
  | 'bolt'
  | 'crown'
  | 'drop'
  | 'confetti'
  | 'streak'
  | 'impact'
  | 'ring'
  | 'dot'
  | 'zzz'
  | 'rainbow';

export const INK = '#3b1e1c';

const outline = `stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"`;

const SYMBOLS: Record<Shape, string> = {
  star: `<path fill="currentColor" ${outline} d="M12 2.2l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 16.9l-5.9 3.3 1.3-6.6-4.9-4.5 6.6-.8z"/>`,
  sparkle: `<path fill="currentColor" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round" d="M12 1.5C12.9 8.2 15.8 11.1 22.5 12 15.8 12.9 12.9 15.8 12 22.5 11.1 15.8 8.2 12.9 1.5 12 8.2 11.1 11.1 8.2 12 1.5z"/>`,
  heart: `<path fill="currentColor" ${outline} d="M12 20.6C5.6 16.3 2.4 12.7 2.4 8.9 2.4 6 4.6 3.8 7.4 3.8c1.9 0 3.5 1 4.6 2.6 1.1-1.6 2.7-2.6 4.6-2.6 2.8 0 5 2.2 5 5.1 0 3.8-3.2 7.4-9.6 11.7z"/>`,
  flower: `<g fill="currentColor" ${outline}><circle cx="12" cy="6.6" r="4.2"/><circle cx="17.1" cy="10.3" r="4.2"/><circle cx="15.2" cy="16.4" r="4.2"/><circle cx="8.8" cy="16.4" r="4.2"/><circle cx="6.9" cy="10.3" r="4.2"/></g><circle cx="12" cy="12" r="3.3" fill="#ffd23f" ${outline}/>`,
  cloud: `<path fill="currentColor" ${outline} d="M7 19h10.5a4.5 4.5 0 0 0 .6-9 6 6 0 0 0-11.5-1A4.6 4.6 0 0 0 7 19z"/>`,
  bubble: `<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".35" ${outline}/><path d="M7.4 10.2a5 5 0 0 1 3.6-3.6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`,
  note: `<path fill="currentColor" ${outline} d="M10.5 3.5v11.8a3.7 3.1 0 1 0 2 2.6V8.4c2.1.5 4.1 1.6 5.2 3.6.5-3.8-2.3-6.6-7.2-8.5z"/>`,
  bolt: `<path fill="currentColor" ${outline} d="M13.8 1.5 4.6 13.4h6.2l-1.6 9.1 9.7-12.6h-6.3z"/>`,
  crown: `<path fill="currentColor" ${outline} d="M3.2 18.2 2 7.6l5.3 4.1L12 4l4.7 7.7L22 7.6l-1.2 10.6z"/><path fill="currentColor" ${outline} d="M3.2 18.2h17.6v3H3.2z"/>`,
  drop: `<path fill="currentColor" ${outline} d="M12 2.5c3.2 4.6 6 8.2 6 11.6a6 6 0 0 1-12 0c0-3.4 2.8-7 6-11.6z"/><path d="M9 14.5a3 3 0 0 0 2 2.6" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`,
  confetti: `<rect x="7.5" y="3" width="9" height="18" rx="1.4" fill="currentColor"/>`,
  streak: `<path d="M1.5 12h21" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`,
  impact: `<g stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4M4.6 4.6l2.8 2.8M16.6 16.6l2.8 2.8M4.6 19.4l2.8-2.8M16.6 7.4l2.8-2.8"/></g>`,
  ring: `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.2"/>`,
  dot: `<circle cx="12" cy="12" r="7" fill="currentColor"/>`,
  zzz: `<path d="M6.5 6.5h11l-11 11h11" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  rainbow: `<g fill="none" stroke-width="2.8" stroke-linecap="round"><path d="M3 18a9 9 0 0 1 18 0" stroke="#ff595e"/><path d="M6.2 18a5.8 5.8 0 0 1 11.6 0" stroke="#ffca3a"/><path d="M9.3 18a2.7 2.7 0 0 1 5.4 0" stroke="#1982c4"/></g>`,
};

export const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(SYMBOLS)
  .map(([name, body]) => `<symbol id="fx-${name}" viewBox="0 0 24 24" overflow="visible">${body}</symbol>`)
  .join('')}</defs></svg>`;

// Colors for medals and other moments that aren't about one character.
export const PALETTES = {
  gold: ['#ffc93c', '#ffe27a', '#fff3b0', '#f2a516'],
  silver: ['#e3e7ec', '#c3cad4', '#ffffff', '#9aa4b1'],
  bronze: ['#d48a4c', '#eab27c', '#b26a2e', '#f6d2aa'],
  party: ['#d42f48', '#ffc93c', '#78a6e6', '#ff8cc0', '#7ccc8b', '#fffaf2'],
  sweat: ['#9bd8ff'],
  sigh: ['#fffaf2'],
  light: ['#fffaf2'],
  dark: [INK],
  dust: ['#f9e6c8', '#f1d5ab', '#fffaf2'],
} as const;
