import React from 'react';
import { Composition } from 'remotion';
import { popQuizFilmConfig } from '../projects/pop-quiz/Film.js';
import { popQuizLoopConfig } from '../projects/pop-quiz/Loop.js';

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id={popQuizFilmConfig.id}
      component={popQuizFilmConfig.component}
      durationInFrames={popQuizFilmConfig.durationInFrames}
      fps={popQuizFilmConfig.fps}
      width={popQuizFilmConfig.width}
      height={popQuizFilmConfig.height}
    />
    <Composition
      id={popQuizLoopConfig.id}
      component={popQuizLoopConfig.component}
      durationInFrames={popQuizLoopConfig.durationInFrames}
      fps={popQuizLoopConfig.fps}
      width={popQuizLoopConfig.width}
      height={popQuizLoopConfig.height}
    />
  </>
);