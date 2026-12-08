# Pop Quiz launch film

Remotion timeline + **real host footage** captured by driving `http://localhost:3000/host` in headless Chromium. Follows the [**product-launch-video**](https://skills.sh/benlaval23/product-launch-video/product-launch-video) skill.

Headline: **Scan. Play. Brag.**

## Prerequisites

- Node 20+
- [ffmpeg](https://ffmpeg.org/) on `PATH`
- Pop Quiz running (`npm run dev` from repo root)
- `npx playwright install chromium` (once, from this directory)

## Commands

```bash
cd film
npm install
npx playwright install chromium

# terminal 1 (repo root)
npm run dev

# terminal 2
npm run check-geometry    # verify 2× capture
npm run check-webgl       # only if you add WebGL shots
npm run capture:pop-quiz  # → captures/pop-quiz/lobby.webm
npm run mezzanine:pop-quiz # → public/pop-quiz/lobby.mov (all-intra — required for render)
npm run studio
npm run render:pop-quiz
```

## Layout

```
lib/                 capture driver, cursor, mezzanine, checks
src/primitives/      Footage, Statement
projects/pop-quiz/   brand, shots, capture script, Film + Loop
public/pop-quiz/     mezzanine plates (committed when ready)
captures/            raw takes (gitignored)
out/                 renders (gitignored)
```

## Next shots to capture

1. **round** — needs scripted phone player(s) joining via Socket.IO or a test harness
2. **scoreboard** — animated character race (`Results.jsx`)
3. **podium** — final standings

After each take: mezzanine → swap placeholders in `projects/pop-quiz/Film.tsx` → `npm run contact-sheet -- public/pop-quiz/lobby.mov`.

## Music

Film is cut on a **120 BPM grid** (2s bars @ 30fps). Ship silent; add a track later and nudge cuts to its drop.

## Licensing

Remotion is free for individuals and companies ≤3 employees; larger orgs need a commercial licence before public distribution.