import React from 'react';
import { Freeze, OffthreadVideo, Sequence, staticFile } from 'remotion';
import { FPS } from '../../src/theme.js';
import { POP_QUIZ_SHOTS } from './shots.js';

/** Short loop: lobby footage cross-faded into its own first frame (skill shipping pattern). */
export const PopQuizLoop: React.FC = () => {
  const loopFrames = POP_QUIZ_SHOTS.lobby.durationFrames;
  const cross = 15;

  return (
    <>
      <OffthreadVideo
        src={staticFile(POP_QUIZ_SHOTS.lobby.mezzanineFile)}
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
      <Sequence from={loopFrames - cross} durationInFrames={cross}>
        <Freeze frame={0}>
          <OffthreadVideo
            src={staticFile(POP_QUIZ_SHOTS.lobby.mezzanineFile)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </Freeze>
      </Sequence>
    </>
  );
};

export const popQuizLoopConfig = {
  id: 'PopQuizLoop',
  component: PopQuizLoop,
  durationInFrames: POP_QUIZ_SHOTS.lobby.durationFrames,
  fps: FPS,
  width: 1920,
  height: 1080,
} as const;