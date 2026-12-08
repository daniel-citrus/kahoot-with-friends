import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { Footage } from '../../src/primitives/Footage.js';
import { Statement } from '../../src/primitives/Statement.js';
import { bars, FPS } from '../../src/theme.js';
import { popQuizBrand } from './brand.js';
import { POP_QUIZ_SHOTS, TOTAL_FILM_FRAMES } from './shots.js';

/**
 * ~40s launch film — frame-exact sequences (no TransitionSeries) on a 120 BPM grid.
 * Acts: hook → lobby → play → brag (footage placeholders until more shots exist).
 */
export const PopQuizFilm: React.FC = () => {
  const t0 = 0;
  const t1 = bars(1);
  const t2 = t1 + POP_QUIZ_SHOTS.lobby.durationFrames;
  const t3 = t2 + bars(2);
  const t4 = t3 + bars(2);
  const tail = TOTAL_FILM_FRAMES - (t4 + bars(2));

  return (
    <AbsoluteFill>
      <Sequence from={t0} durationInFrames={bars(1)} name="hook-dark">
        <Statement
          line={popQuizBrand.headline}
          sub={popQuizBrand.tagline}
          variant="dark"
          durationInFrames={bars(1)}
        />
      </Sequence>

      <Sequence from={t1} durationInFrames={POP_QUIZ_SHOTS.lobby.durationFrames} name="scan-lobby">
        <Footage src={POP_QUIZ_SHOTS.lobby.mezzanineFile} />
      </Sequence>

      <Sequence from={t2} durationInFrames={bars(2)} name="play-card">
        <Statement line="Phones answer. TV hosts." variant="light" durationInFrames={bars(2)} />
      </Sequence>

      <Sequence from={t3} durationInFrames={bars(2)} name="play-placeholder">
        <Statement
          line="Capture: opening → question → reveal"
          sub="pnpm capture:pop-quiz round"
          variant="dark"
          durationInFrames={bars(2)}
        />
      </Sequence>

      <Sequence from={t4} durationInFrames={bars(2)} name="brag-card">
        <Statement line="Brag." sub="Scoreboard → podium (capture TBD)" variant="light" durationInFrames={bars(2)} />
      </Sequence>

      {tail > 0 ? (
        <Sequence from={t4 + bars(2)} durationInFrames={tail} name="cta">
          <Statement
            line="pop-quiz on the big screen"
            sub="npm start · same Wi‑Fi · scan the code"
            variant="dark"
            durationInFrames={tail}
          />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};

export const popQuizFilmConfig = {
  id: 'PopQuizFilm',
  component: PopQuizFilm,
  durationInFrames: TOTAL_FILM_FRAMES,
  fps: FPS,
  width: 1920,
  height: 1080,
} as const;