// The game's emblem: a pink cowboy hat with a white band and a red bow.
export function Emblem({ className = '' }) {
  return (
    <svg viewBox="0 0 96 64" className={className} aria-hidden="true">
      <g className="stroke-ink" strokeWidth="3.5" strokeLinejoin="round">
        <path className="fill-melody" d="M26 44C24 31 24 16 32 12c5-2 9 3 16 3s11-5 16-3c8 4 8 19 6 32z" />
        <path className="fill-paper" d="M25.6 33c15 3.5 29.8 3.5 44.8 0l-.4 8c-15 3.5-29 3.5-44 0z" />
        <path className="fill-melody" d="M5 40c8 11 28 15 43 15s35-4 43-15c-6-3-14 4-43 4S11 37 5 40z" />
        <g className="fill-bow" strokeWidth="2.5">
          <path d="M40 37c-7-8-14-6-13 0s7 7 13 0z" />
          <path d="M40 37c7-8 14-6 13 0s-7 7-13 0z" />
          <circle cx="40" cy="37" r="3.6" />
        </g>
      </g>
    </svg>
  );
}

// The game title in painted-sign lettering, with the hat beside it (or above it when stacked).
export function Logo({ title, as: Tag = 'p', stacked = false, className = '', style }) {
  return (
    <Tag className={`font-display leading-none text-bow sign-text ${className}`} style={style}>
      <Emblem
        className={
          stacked ? 'mx-auto mb-[0.15em] block w-[min(1.9em,46vw)]' : 'mr-[0.3em] inline-block w-[1.7em] align-[-0.2em]'
        }
      />
      {title}
    </Tag>
  );
}
