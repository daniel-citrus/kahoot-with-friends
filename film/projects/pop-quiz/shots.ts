/** Shot list — durations are guides for the edit; bound Footage by real mezzanine length. */
export const POP_QUIZ_SHOTS = {
  lobby: {
    id: 'lobby',
    mezzanineFile: 'pop-quiz/lobby.mov',
    /** Target visible action length after trim */
    durationFrames: 120,
    setup: 'Open host lobby; wait for QR + “Scan to join”.',
    action: 'Hold on lobby; subtle cursor pass over QR.',
  },
} as const;

export type PopQuizShotId = keyof typeof POP_QUIZ_SHOTS;

export const TOTAL_FILM_FRAMES = 1200; // ~40s @ 30fps