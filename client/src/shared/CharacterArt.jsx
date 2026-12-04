import { characterById } from '@lib/characters.js';

// A player's character, a cut-out sticker on a transparent square. Size it with a width class. The
// player's name usually sits beside it, so it's decorative unless given `alt`.
export function CharacterArt({ id, alt = '', className = '' }) {
  if (!characterById(id)) return null;
  return (
    <img
      src={`/characters/${id}.webp`}
      alt={alt}
      width="320"
      height="320"
      draggable={false}
      className={`aspect-square flex-none select-none ${className}`}
    />
  );
}
