import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright';
import { CURSOR_INIT_SCRIPT, moveCursor } from '../../lib/cursor.js';
import { CHROMIUM_ARGS } from '../../lib/driver.js';

const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const base = process.env.POP_QUIZ_ORIGIN ?? 'http://127.0.0.1:3017';
const outDir = path.join(root, 'captures', 'pop-quiz', 'gameplay-10');
const renderPath = path.join(root, 'out', 'pop-quiz', 'gameplay-10.mp4');

const PLAYERS = [
  { name: 'Ada', character: 'Acorn fox', answer: 'B: Canberra' },
  { name: 'Bea', character: 'Star bear', answer: 'A: Sydney' },
  { name: 'Cam', character: 'Raincoat frog', answer: 'B: Canberra' },
  { name: 'Dee', character: 'Raccoon', answer: 'C: Melbourne' },
  { name: 'Eli', character: 'Diver penguin', answer: 'B: Canberra' },
  { name: 'Fay', character: 'Cinnamon', answer: 'B: Canberra' },
  { name: 'Gus', character: 'Chick', answer: 'D: Perth' },
  { name: 'Hal', character: 'Axolotl', answer: 'B: Canberra' },
  { name: 'Ivy', character: 'Sprout', answer: 'A: Sydney' },
  { name: 'Joe', character: 'Pudding', answer: 'B: Canberra' },
] as const;

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(path.dirname(renderPath), { recursive: true });

const browser = await chromium.launch({ headless: true, args: [...CHROMIUM_ARGS] });

async function open(viewport: { width: number; height: number }, videoScale: number) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 0,
    recordVideo: {
      dir: outDir,
      size: { width: viewport.width * videoScale, height: viewport.height * videoScale },
    },
  });
  await context.addInitScript(CURSOR_INIT_SCRIPT);
  const page = await context.newPage();
  return { context, page };
}

async function tap(page: Page, locator: ReturnType<Page['getByRole']>) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Missing tap target');
  await moveCursor(page, box.x + box.width / 2, box.y + box.height / 2);
  await locator.click();
}

async function join(page: Page, name: string, character: string) {
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Next: pick a character' }).click();
  const pick = page.getByRole('button', { name: character, exact: true });
  await pick.waitFor();
  await pick.click();
  await page.getByText(name, { exact: true }).waitFor();
}

const host = await open({ width: 1280, height: 720 }, 2);
const phones = [];
for (const player of PLAYERS) {
  phones.push({ ...player, ...(await open({ width: 390, height: 844 }, 1)) });
}

try {
  await Promise.all([
    host.page.goto(`${base}/host`, { waitUntil: 'domcontentloaded' }),
    ...phones.map((phone) => phone.page.goto(base, { waitUntil: 'domcontentloaded' })),
  ]);
  await host.page.getByRole('heading', { name: 'Scan to join' }).waitFor();
  await Promise.all(phones.map((phone) => phone.page.getByLabel('Your name').waitFor()));
  await host.page.waitForTimeout(600);

  for (const phone of phones) {
    await join(phone.page, phone.name, phone.character);
    await host.page.getByText(phone.name, { exact: true }).waitFor();
    await host.page.waitForTimeout(180);
  }
  await host.page.getByRole('button', { name: 'Start quiz' }).waitFor();
  await host.page.waitForTimeout(700);
  await tap(host.page, host.page.getByRole('button', { name: 'Start quiz' }));

  await phones[0].page.getByRole('button', { name: 'B: Canberra' }).waitFor({ timeout: 20_000 });
  await host.page.waitForTimeout(400);
  // Two waves, so the host's answer count climbs instead of jumping to 10.
  await Promise.all(phones.slice(0, 5).map((phone) => phone.page.getByRole('button', { name: phone.answer }).click()));
  await host.page.waitForTimeout(700);
  await Promise.all(phones.slice(5).map((phone) => phone.page.getByRole('button', { name: phone.answer }).click()));

  await host.page.getByRole('button', { name: 'Next question' }).waitFor({ timeout: 20_000 });
  // End during the scoreboard. Waiting out the full 4s rolls into the next question.
  await host.page.waitForTimeout(1800);
  await tap(host.page, host.page.getByRole('button', { name: 'End game' }));
  await host.page.getByText('End the game now?').waitFor();
  await tap(host.page, host.page.getByRole('button', { name: 'End game' }));
  await host.page.getByRole('button', { name: 'Play again' }).waitFor();
  // 1st place lands at 2.4s; the rest of a 10-player room appears at 3.2s.
  await host.page.waitForTimeout(6500);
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

const phoneW = 156;
const phoneH = Math.round((phoneW * 844) / 390);
const cols = 5;
const gapX = 12;
const gapY = 40;
const gridW = cols * phoneW + (cols - 1) * gapX;
const gridX = 1920 - 28 - gridW;
const gridY = 196;
const hostW = gridX - 56;
const hostH = Math.round((hostW * 9) / 16);
const hostY = gridY + Math.round((2 * phoneH + gapY - hostH) / 2);

const filters = [
  'color=c=0xfff0f6:s=1920x1080:r=30[bg]',
  `[0:v]fps=30,scale=${hostW - 8}:${hostH - 8}:force_original_aspect_ratio=decrease,pad=${hostW}:${hostH}:4:4:0x3b1e1c[host]`,
];
for (let i = 0; i < PLAYERS.length; i++) {
  filters.push(
    `[${i + 1}:v]fps=30,scale=${phoneW - 8}:${phoneH - 8}:force_original_aspect_ratio=decrease,pad=${phoneW}:${phoneH}:4:4:0x3b1e1c[p${i}]`,
  );
}

let chain = `[bg][host]overlay=28:${hostY}:shortest=1[v0]`;
const labels: string[] = [];
for (let i = 0; i < PLAYERS.length; i++) {
  const col = i % cols;
  const row = Math.floor(i / cols);
  const x = gridX + col * (phoneW + gapX);
  const y = gridY + row * (phoneH + gapY);
  chain += `;[v${i}][p${i}]overlay=${x}:${y}:shortest=1[v${i + 1}]`;
  labels.push(
    `drawtext=fontfile='${font}':text='${PLAYERS[i].name}':fontsize=20:fontcolor=0x3b1e1c:x=${x}:y=${y - 28}`,
  );
}

filters.push(chain);
filters.push(
  `[v${PLAYERS.length}]drawtext=fontfile='${bold}':text='Pop Quiz':fontsize=40:fontcolor=0x3b1e1c:x=32:y=36,` +
    `drawtext=fontfile='${font}':text='Host screen':fontsize=24:fontcolor=0x3b1e1c:x=32:y=88,` +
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
