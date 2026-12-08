import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { popQuizBrand } from '../../projects/pop-quiz/brand.js';
import { FPS } from '../theme.js';

type Props = {
  line: string;
  sub?: string;
  variant: 'dark' | 'light';
  durationInFrames: number;
};

export const Statement: React.FC<Props> = ({ line, sub, variant, durationInFrames }) => {
  const frame = useCurrentFrame();
  const fadeIn = interpolate(frame, [0, FPS / 2], [0, 1], { extrapolateRight: 'clamp' });
  const fadeOut = interpolate(
    frame,
    [durationInFrames - FPS / 2, durationInFrames],
    [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );
  const opacity = Math.min(fadeIn, fadeOut);

  const dark = variant === 'dark';
  const bg = dark ? popQuizBrand.palette.ink : popQuizBrand.palette.gingham;
  const color = dark ? popQuizBrand.palette.paper : popQuizBrand.palette.ink;

  return (
    <AbsoluteFill
      style={{
        background: bg,
        color,
        fontFamily: popQuizBrand.fonts.sans,
        justifyContent: 'center',
        alignItems: 'center',
        padding: '8%',
        opacity,
      }}
    >
      <div style={{ maxWidth: 960, textAlign: 'center' }}>
        <p
          style={{
            fontFamily: popQuizBrand.fonts.display,
            fontSize: 96,
            lineHeight: 1,
            margin: 0,
          }}
        >
          {line}
        </p>
        {sub ? (
          <p style={{ fontSize: 34, marginTop: 28, opacity: 0.92, fontWeight: 500 }}>{sub}</p>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};