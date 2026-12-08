import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { moveCursor } from '../../lib/cursor.js';
import { launchCapture } from '../../lib/driver.js';
import { POP_QUIZ_SHOTS } from './shots.js';

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const shotArg = process.argv[2] ?? 'lobby';
const hostUrl = process.env.POP_QUIZ_HOST_URL ?? 'http://localhost:3000/host';

if (shotArg !== 'lobby') {
  console.error('Only lobby is scaffolded. Add shots in capture.ts.');
  process.exit(1);
}

const videoDir = path.join(root, 'captures', 'pop-quiz');
fs.mkdirSync(videoDir, { recursive: true });

const { browser, context, page } = await launchCapture(videoDir);

try {
  // setup — not recorded as a separate file; short navigate before action
  await page.goto(hostUrl, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Scan to join' }).waitFor({ timeout: 15_000 });

  const box = await page.getByRole('img', { name: /QR code/i }).boundingBox();
  if (box) {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await moveCursor(page, cx - 80, cy - 40);
    await page.waitForTimeout(400);
    await moveCursor(page, cx, cy);
    await page.waitForTimeout(2200);
  } else {
    await page.waitForTimeout(3000);
  }
} finally {
  const video = page.video();
  await page.close();
  await context.close();
  await browser.close();

  if (!video) {
    console.error('No Playwright video attachment.');
    process.exit(1);
  }

  const rawPath = await video.path();
  const outPath = path.join(videoDir, `${POP_QUIZ_SHOTS.lobby.id}.webm`);
  fs.renameSync(rawPath, outPath);
  console.log(`Wrote ${outPath}`);
  console.log('Next: npm run mezzanine:pop-quiz  (requires ffmpeg)');
}