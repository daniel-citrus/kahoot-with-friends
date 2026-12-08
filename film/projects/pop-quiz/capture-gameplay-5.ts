import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright';
import { CURSOR_INIT_SCRIPT, moveCursor } from '../../lib/cursor.js';
import { CHROMIUM_ARGS } from '../../lib/driver.js';
import { mixSfx, type SfxCue } from '../../lib/mix-sfx.js';
import { installSfxLog } from '../../lib/sfx-log.js';

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const base = process.env.POP_QUIZ_ORIGIN ?? 'http://127.0.0.1:3017';
const outDir = path.join(root, 'captures', 'pop-quiz', 'gameplay-5');
const renderPath = path.join(root, 'out', 'pop-quiz', 'gameplay-5.mp4');

const PLAYERS = [
  { name: 'Ada', character: 'Acorn fox' },
  { name: 'Bea', character: 'Star bear' },
  { name: 'Cam', character: 'Raincoat frog' },
  { name: 'Dee', character: 'Raccoon' },
  { name: 'Eli', character: 'Diver penguin' },
] as const;

type Step = { name: string; pause?: number };

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(path.dirname(renderPath), { recursive: true });

const browser = await chromium.launch({
  headless: true,
  args: [...CHROMIUM_ARGS, '--autoplay-policy=no-user-gesture-required'],
});

async function open(
  viewport: { width: number; height: number },
  videoScale: number,
  extraInit: (() => void)[] = [],
) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 0,
    recordVideo: {
      dir: outDir,
      size: { width: viewport.width * videoScale, height: viewport.height * videoScale },
    },
  });
  await context.addInitScript(CURSOR_INIT_SCRIPT);
  for (const script of extraInit) await context.addInitScript(script);
  const page = await context.newPage();
  return { context, page, openedAt: Date.now() };
}

async function tap(page: Page, locator: ReturnType<Page['getByRole']>) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Missing tap target');
  await moveCursor(page, box.x + box.width / 2, box.y + box.height / 2);
  await locator.click();
}

async function join(page: Page, name: string, character: string) {
  const field = page.getByLabel('Your name');
  await field.click();
  await field.pressSequentially(name, { delay: 70 });
  await page.waitForTimeout(180);
  await page.getByRole('button', { name: 'Next: pick a character' }).click();
  const pick = page.getByRole('button', { name: character, exact: true });
  await pick.waitFor();
  await page.waitForTimeout(280);
  await pick.click();
  await page.getByText(name, { exact: true }).waitFor();
}

/** Think, then tap. `delay` is how long after answers open before the first tap. */
async function answer(page: Page, delay: number, steps: Step[]) {
  await page.waitForTimeout(delay);
  for (const step of steps) {
    await page.getByRole('button', { name: step.name }).click();
    if (step.pause) await page.waitForTimeout(step.pause);
  }
}

const host = await open({ width: 1280, height: 720 }, 2, [installSfxLog]);
let sfxCues: SfxCue[] = [];
const phones = [];
for (const player of PLAYERS) {
  phones.push({ ...player, ...(await open({ width: 390, height: 844 }, 1)) });
}
const [ada, bea, cam, dee, eli] = phones;

try {
  await Promise.all([
    host.page.goto(`${base}/host`, { waitUntil: 'domcontentloaded' }),
    ...phones.map((phone) => phone.page.goto(base, { waitUntil: 'domcontentloaded' })),
  ]);
  await host.page.getByRole('heading', { name: 'Scan to join' }).waitFor();
  await host.page.getByRole('heading', { name: 'Scan to join' }).click();
  await host.page.waitForFunction(() => (window as unknown as { __filmAudioRunning?: boolean }).__filmAudioRunning === true);
  await Promise.all(phones.map((phone) => phone.page.getByLabel('Your name').waitFor()));
  await host.page.waitForTimeout(700);

  for (const phone of phones) {
    await join(phone.page, phone.name, phone.character);
    await host.page.getByText(phone.name, { exact: true }).waitFor();
    await host.page.waitForTimeout(350);
  }
  await host.page.waitForTimeout(600);
  await tap(host.page, host.page.getByRole('button', { name: 'Start quiz' }));

  // Q1 — capital of Australia. A few seconds to read, then answers trickle in.
  await ada.page.getByRole('button', { name: 'B: Canberra' }).waitFor({ timeout: 20_000 });
  await Promise.all([
    answer(ada.page, 1600, [{ name: 'B: Canberra' }]),
    answer(cam.page, 2800, [{ name: 'B: Canberra' }]),
    answer(eli.page, 4300, [{ name: 'B: Canberra' }]),
    answer(bea.page, 5600, [{ name: 'A: Sydney' }]),
    answer(dee.page, 7400, [{ name: 'C: Melbourne' }]),
  ]);

  // Q2 — mammals, pick every right one. Longer, because each person taps twice.
  await ada.page.getByRole('button', { name: 'A: Dolphin' }).waitFor({ timeout: 25_000 });
  await Promise.all([
    answer(ada.page, 1900, [
      { name: 'A: Dolphin', pause: 550 },
      { name: 'C: Bat', pause: 420 },
      { name: 'Submit answers' },
    ]),
    answer(eli.page, 2700, [
      { name: 'A: Dolphin', pause: 700 },
      { name: 'C: Bat', pause: 480 },
      { name: 'Submit answers' },
    ]),
    answer(bea.page, 4100, [
      { name: 'C: Bat', pause: 650 },
      { name: 'A: Dolphin', pause: 500 },
      { name: 'Submit answers' },
    ]),
    answer(cam.page, 3400, [
      { name: 'A: Dolphin', pause: 800 },
      { name: 'B: Shark', pause: 460 },
      { name: 'Submit answers' },
    ]),
    answer(dee.page, 6200, [
      { name: 'D: Penguin', pause: 750 },
      { name: 'B: Shark', pause: 520 },
      { name: 'Submit answers' },
    ]),
  ]);

  // Q3 — true/false. Quicker, but not instant. Timer is 10s, so the last tap stays inside it.
  await ada.page.getByRole('button', { name: 'A: True' }).waitFor({ timeout: 25_000 });
  await Promise.all([
    answer(ada.page, 1100, [{ name: 'A: True' }]),
    answer(bea.page, 2000, [{ name: 'A: True' }]),
    answer(cam.page, 2900, [{ name: 'A: True' }]),
    answer(dee.page, 4100, [{ name: 'A: True' }]),
    answer(eli.page, 5200, [{ name: 'B: False' }]),
  ]);

  // The sample quiz has more questions. End on the third scoreboard, before the next one starts.
  await host.page.getByRole('button', { name: 'Next question' }).waitFor({ timeout: 20_000 });
  await host.page.waitForTimeout(2400);
  await tap(host.page, host.page.getByRole('button', { name: 'End game' }));
  await host.page.getByText('End the game now?').waitFor();
  await tap(host.page, host.page.getByRole('button', { name: 'End game' }));
  await host.page.getByRole('button', { name: 'Play again' }).waitFor();
  await host.page.waitForTimeout(6500);
  sfxCues = await host.page.evaluate(() => (window as unknown as { __filmCues: SfxCue[] }).__filmCues);
} finally {
  const shots = [host, ...phones];
  const videos = shots.map((shot) => shot.page.video());
  await Promise.all(shots.map((shot) => shot.page.close()));
  await Promise.all(shots.map((shot) => shot.context.close()));
  await browser.close();

  const names = ['host.webm', ...PLAYERS.map((player) => `${player.name.toLowerCase()}.webm`)];
  for (let i = 0; i < names.length; i++) {
    const video = videos[i];
    if (!video) throw new Error(`No video for ${names[i]}`);
    const dest = path.join(outDir, names[i]);
    fs.renameSync(await video.path(), dest);
    console.log(dest);
  }
}

const font = '/System/Library/Fonts/Supplemental/Arial.ttf';
const bold = '/System/Library/Fonts/Supplemental/Arial Bold.ttf';

const phoneH = 392;
const phoneW = Math.round((phoneH * 390) / 844);
const gapX = 18;
const rowW = PLAYERS.length * phoneW + (PLAYERS.length - 1) * gapX;
const rowX = Math.round((1920 - rowW) / 2);
const phoneY = 1080 - 16 - phoneH;
const hostH = 520;
const hostW = Math.round((hostH * 16) / 9);
const hostX = Math.round((1920 - hostW) / 2);
const hostY = 92;

const filters = [
  'color=c=0xfff0f6:s=1920x1080:r=30[bg]',
  `[0:v]fps=30,scale=${hostW - 8}:${hostH - 8}:force_original_aspect_ratio=decrease,pad=${hostW}:${hostH}:4:4:0x3b1e1c[host]`,
];
for (let i = 0; i < PLAYERS.length; i++) {
  filters.push(
    `[${i + 1}:v]fps=30,scale=${phoneW - 8}:${phoneH - 8}:force_original_aspect_ratio=decrease,pad=${phoneW}:${phoneH}:4:4:0x3b1e1c[p${i}]`,
  );
}

let chain = `[bg][host]overlay=${hostX}:${hostY}:shortest=1[v0]`;
const labels: string[] = [];
for (let i = 0; i < PLAYERS.length; i++) {
  const x = rowX + i * (phoneW + gapX);
  chain += `;[v${i}][p${i}]overlay=${x}:${phoneY}:shortest=1[v${i + 1}]`;
  labels.push(
    `drawtext=fontfile='${font}':text='${PLAYERS[i].name}':fontsize=22:fontcolor=0x3b1e1c:x=${x}:y=${phoneY - 30}`,
  );
}

filters.push(chain);
filters.push(
  `[v${PLAYERS.length}]drawtext=fontfile='${bold}':text='Pop Quiz':fontsize=40:fontcolor=0x3b1e1c:x=36:y=28,` +
    `drawtext=fontfile='${font}':text='Host screen':fontsize=24:fontcolor=0x3b1e1c:x=36:y=76,` +
    labels.join(',') +
    '[out]',
);

execFileSync(
  'ffmpeg',
  [
    '-y',
    '-i', path.join(outDir, 'host.webm'),
    ...PLAYERS.map((player) => ['-i', path.join(outDir, `${player.name.toLowerCase()}.webm`)]).flat(),
    '-filter_complex', filters.join(';'),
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

const probe = execFileSync(
  'ffprobe',
  ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', renderPath],
  { encoding: 'utf8' },
).trim();

console.log(`Wrote ${renderPath} (${probe}s)`);

const sfxDir = path.join(root, '..', 'client', 'public', 'sfx');
mixSfx(renderPath, sfxCues, host.openedAt, sfxDir);
