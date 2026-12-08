import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';
import { CURSOR_INIT_SCRIPT, moveCursor } from '../../lib/cursor.js';
import { CHROMIUM_ARGS } from '../../lib/driver.js';

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const base = process.env.POP_QUIZ_ORIGIN ?? 'http://127.0.0.1:3017';
const outDir = path.join(root, 'captures', 'pop-quiz', 'gameplay');
const renderPath = path.join(root, 'out', 'pop-quiz', 'gameplay.mp4');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(path.dirname(renderPath), { recursive: true });

const browser = await chromium.launch({ headless: true, args: [...CHROMIUM_ARGS] });

async function open(viewport: { width: number; height: number }, label: string) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 0,
    recordVideo: {
      dir: outDir,
      size: { width: viewport.width * 2, height: viewport.height * 2 },
    },
  });
  await context.addInitScript(CURSOR_INIT_SCRIPT);
  const page = await context.newPage();
  return { context, page, label };
}

async function tap(page: Page, locator: ReturnType<Page['getByRole']>) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`No box for ${locator}`);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await moveCursor(page, x, y);
  await page.waitForTimeout(180);
  await locator.click();
}

async function join(page: Page, name: string, character: string) {
  await page.getByLabel('Your name').fill('');
  await page.getByLabel('Your name').pressSequentially(name, { delay: 90 });
  await tap(page, page.getByRole('button', { name: 'Next: pick a character' }));
  await page.getByRole('heading', { name: 'Pick your character' }).waitFor();
  await page.waitForTimeout(350);
  await tap(page, page.getByRole('button', { name: character, exact: true }));
  await page.getByText(name, { exact: true }).waitFor();
}

const host = await open({ width: 1280, height: 720 }, 'host');
const ada = await open({ width: 390, height: 844 }, 'ada');
const bea = await open({ width: 390, height: 844 }, 'bea');

try {
  await Promise.all([
    host.page.goto(`${base}/host`, { waitUntil: 'networkidle' }),
    ada.page.goto(base, { waitUntil: 'networkidle' }),
    bea.page.goto(base, { waitUntil: 'networkidle' }),
  ]);
  await host.page.getByRole('heading', { name: 'Scan to join' }).waitFor();
  await ada.page.getByLabel('Your name').waitFor();
  await bea.page.getByLabel('Your name').waitFor();
  await host.page.waitForTimeout(900);

  await join(ada.page, 'Ada', 'Acorn fox');
  await host.page.getByText('Ada', { exact: true }).waitFor();
  await host.page.waitForTimeout(700);
  await join(bea.page, 'Bea', 'Star bear');
  await host.page.getByText('Bea', { exact: true }).waitFor();
  await host.page.waitForTimeout(900);

  await tap(host.page, host.page.getByRole('button', { name: 'Start quiz' }));

  await ada.page.getByRole('button', { name: 'B: Canberra' }).waitFor({ timeout: 20_000 });
  await ada.page.waitForTimeout(500);
  await tap(ada.page, ada.page.getByRole('button', { name: 'B: Canberra' }));
  await ada.page.waitForTimeout(700);
  await tap(bea.page, bea.page.getByRole('button', { name: 'A: Sydney' }));

  // One question, then the scoreboard, then the podium — keeps the clip inside 40s.
  await host.page.getByRole('button', { name: 'Next question' }).waitFor({ timeout: 20_000 });
  await host.page.waitForTimeout(3400);
  await tap(host.page, host.page.getByRole('button', { name: 'End game' }));
  await host.page.getByText('End the game now?').waitFor();
  await tap(host.page, host.page.getByRole('button', { name: 'End game' }));
  await host.page.getByRole('button', { name: 'Play again' }).waitFor();
  // 1st place drops in at 2.4s. Hold long enough to see both characters landed.
  await host.page.waitForTimeout(7000);
} finally {
  const saves = [
    [host, 'host.webm'],
    [ada, 'ada.webm'],
    [bea, 'bea.webm'],
  ] as const;
  const videos = saves.map(([shot]) => shot.page.video());
  await Promise.all(saves.map(([shot]) => shot.page.close()));
  await Promise.all(saves.map(([shot]) => shot.context.close()));
  await browser.close();

  for (let i = 0; i < saves.length; i++) {
    const video = videos[i];
    if (!video) throw new Error(`No video for ${saves[i][1]}`);
    const raw = await video.path();
    const dest = path.join(outDir, saves[i][1]);
    fs.renameSync(raw, dest);
    console.log(dest);
  }
}

const font = '/System/Library/Fonts/Supplemental/Arial.ttf';
const bold = '/System/Library/Fonts/Supplemental/Arial Bold.ttf';

execFileSync(
  'ffmpeg',
  [
    '-y',
    '-i', path.join(outDir, 'host.webm'),
    '-i', path.join(outDir, 'ada.webm'),
    '-i', path.join(outDir, 'bea.webm'),
    '-filter_complex',
    [
      'color=c=0xfff0f6:s=1920x1080:r=30[bg]',
      '[0:v]fps=30,scale=1180:664:force_original_aspect_ratio=decrease,pad=1188:672:4:4:0x3b1e1c[host]',
      '[1:v]fps=30,scale=276:597:force_original_aspect_ratio=decrease,pad=284:605:4:4:0x3b1e1c[ada]',
      '[2:v]fps=30,scale=276:597:force_original_aspect_ratio=decrease,pad=284:605:4:4:0x3b1e1c[bea]',
      '[bg][host]overlay=36:188:shortest=1[a]',
      '[a][ada]overlay=1288:168:shortest=1[b]',
      '[b][bea]overlay=1600:168:shortest=1[c]',
      `[c]drawtext=fontfile='${bold}':text='Pop Quiz':fontsize=42:fontcolor=0x3b1e1c:x=40:y=36,` +
        `drawtext=fontfile='${font}':text='Host screen':fontsize=28:fontcolor=0x3b1e1c:x=40:y=100,` +
        `drawtext=fontfile='${font}':text='Ada':fontsize=28:fontcolor=0x3b1e1c:x=1288:y=124,` +
        `drawtext=fontfile='${font}':text='Bea':fontsize=28:fontcolor=0x3b1e1c:x=1600:y=124[out]`,
    ].join(';'),
    '-map', '[out]',
    '-an',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-crf', '18',
    '-movflags', '+faststart',
    renderPath,
  ],
  { stdio: 'inherit' },
);

const probe = execFileSync('ffprobe', [
  '-v', 'error',
  '-show_entries', 'format=duration',
  '-of', 'default=nw=1:nk=1',
  renderPath,
], { encoding: 'utf8' }).trim();

console.log(`Wrote ${renderPath} (${probe}s)`);
