/** Editorial grid: 120 BPM → 1 bar = 60 frames = 2s @ 30fps */
export const FPS = 30;
export const FRAMES_PER_BAR = 60;
export const FRAMES_PER_BEAT = 15;

export function bars(n: number): number {
  return n * FRAMES_PER_BAR;
}

export const springEnter = {
  damping: 200,
  mass: 0.4,
  stiffness: 120,
} as const;