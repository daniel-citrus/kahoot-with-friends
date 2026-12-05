import { memo, useEffect, useLayoutEffect, useRef, type CSSProperties, type PointerEvent } from 'react';
import { characterById } from '@lib/characters.js';
import { Actor } from './actor.ts';
import { boundsOf } from './bounds.ts';
import { play, register } from './director.ts';
import type { Mood, Placement, Rig, Scale } from './types.ts';

interface Props {
  /** The character, by its id in lib/characters.js. */
  id: string;
  /** Whose character this is, which events address it by: usually the player's id. */
  actor: string;
  placement: Placement;
  scale?: Scale;
  mood?: Mood;
  /** A shadow under the feet that shrinks as the character jumps. */
  shadow?: boolean;
  crown?: boolean;
  /** Seconds before the crown pops in. */
  crownDelay?: number;
  /** Wiggles when the mouse moves over it. */
  hover?: boolean;
  /** Decorative unless given: the player's name is usually beside it. */
  alt?: string;
  /** Size it with a width class; it's square. */
  className?: string;
}

const layer = (root: HTMLElement, name: string) => root.querySelector<HTMLElement>(`.lc-${name}`)!;

// A player's character: their cut-out picture (client/public/characters/<id>.webp) inside an
// animation rig. The layers are nested so moves never fight over one transform (see Rig in
// types.ts), and the picture itself is never altered. With animations off it's just the picture.
export const LiveCharacter = memo(function LiveCharacter({
  id,
  actor,
  placement,
  scale = 'small',
  mood = 'calm',
  shadow = false,
  crown = false,
  crownDelay = 0,
  hover = false,
  alt = '',
  className = '',
}: Props) {
  const root = useRef<HTMLSpanElement>(null);
  const performer = useRef<Actor | null>(null);
  const known = Boolean(characterById(id));
  const latest = useRef({ id, mood, scale, crown, crownDelay });
  latest.current = { id, mood, scale, crown, crownDelay };

  // A new actor whenever who or where changes; a new character, size, mood or crown just updates it
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const rig: Rig = {
      root: el,
      shadow: el.querySelector<HTMLElement>('.lc-shadow'),
      idle: layer(el, 'idle'),
      move: layer(el, 'move'),
      aura: layer(el, 'aura'),
      turn: layer(el, 'turn'),
      squash: layer(el, 'squash'),
      crown: layer(el, 'crown'),
    };
    const now = latest.current;
    const a = new Actor(rig, { key: actor, placement, scale: now.scale, character: now.id, mood: now.mood });
    if (now.crown) a.setCrown(true, now.crownDelay);
    performer.current = a;
    const unregister = register(a);
    return () => {
      unregister();
      performer.current = null;
    };
  }, [actor, placement, shadow, known]);

  useEffect(() => performer.current?.setCharacter(id), [id]);
  useEffect(() => performer.current?.setScale(scale), [scale]);
  useEffect(() => performer.current?.setMood(mood), [mood]);
  useEffect(() => performer.current?.setCrown(crown, latest.current.crownDelay), [crown]);

  if (!known) return null;
  const b = boundsOf(id);
  const vars = { '--top': b.top, '--bottom': b.bottom, '--feet-l': b.feetLeft, '--feet-w': b.feetRight - b.feetLeft } as CSSProperties;
  const onHover = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') play(actor, placement, 'hover');
  };

  return (
    <span ref={root} className={`live-char ${className}`} style={vars} onPointerEnter={hover ? onHover : undefined}>
      {shadow && <span className="lc-shadow" />}
      <span className="lc-layer lc-idle">
        <span className="lc-layer lc-move">
          <span className="lc-aura" />
          <span className="lc-layer lc-turn">
            <span className="lc-layer lc-squash">
              <img src={`/characters/${id}.webp`} alt={alt} width="320" height="320" draggable={false} className="lc-img" />
              <Crown />
            </span>
          </span>
        </span>
      </span>
    </span>
  );
});

function Crown() {
  return (
    <span className="lc-crown" aria-hidden="true">
      <svg viewBox="0 0 48 38">
        <g stroke="#3b1e1c" strokeLinejoin="round">
          <path d="M6 31 3.5 10.5l11 8.5L24 4.5l9.5 14.5 11-8.5L42 31z" fill="#ffc93c" strokeWidth="2.6" />
          <rect x="5.5" y="29" width="37" height="6.5" rx="2" fill="#f2a516" strokeWidth="2.6" />
          <circle cx="24" cy="22" r="3.3" fill="#d42f48" strokeWidth="1.8" />
          <circle cx="14.5" cy="24" r="2.3" fill="#78a6e6" strokeWidth="1.6" />
          <circle cx="33.5" cy="24" r="2.3" fill="#78a6e6" strokeWidth="1.6" />
          <circle cx="3.5" cy="10.5" r="2.6" fill="#fff3b0" strokeWidth="1.6" />
          <circle cx="24" cy="4.5" r="2.6" fill="#fff3b0" strokeWidth="1.6" />
          <circle cx="44.5" cy="10.5" r="2.6" fill="#fff3b0" strokeWidth="1.6" />
        </g>
      </svg>
    </span>
  );
}
