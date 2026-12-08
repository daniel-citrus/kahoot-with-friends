import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const FFMPEG_CMD =
  'ffmpeg -hide_banner -y -i "$IN" -an -c:v libx264 -crf 14 -g 1 -keyint_min 1 -sc_threshold 0 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 "$OUT"';

function transcodeOne(inPath: string, outPath: string) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const cmd = FFMPEG_CMD.replace('$IN', inPath).replace('$OUT', outPath);
  execSync(cmd, { stdio: 'inherit', shell: '/bin/bash' });
}

const app = process.argv[2] ?? 'pop-quiz';
const capturesDir = path.join(root, 'captures', app);
const publicDir = path.join(root, 'public', app);

if (!fs.existsSync(capturesDir)) {
  console.error(`No captures at ${capturesDir}. Run npm run capture:${app} first.`);
  process.exit(1);
}

const raw = fs.readdirSync(capturesDir).filter((f) => /\.(webm|mp4|mkv)$/i.test(f));

if (raw.length === 0) {
  console.error(`No .webm/.mp4 in ${capturesDir}`);
  process.exit(1);
}

for (const file of raw) {
  const inPath = path.join(capturesDir, file);
  const base = file.replace(/\.[^.]+$/, '');
  const outPath = path.join(publicDir, `${base}.mov`);
  console.log(`Mezzanine: ${inPath} → ${outPath}`);
  transcodeOne(inPath, outPath);
}

console.log(`Done. Footage uses public/${app}/<shot>.mov`);