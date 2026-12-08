import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = process.argv[2];
const out = process.argv[3] ?? path.join(root, 'out', 'contact-sheet.jpg');

if (!src || !fs.existsSync(src)) {
  console.error('Usage: npm run contact-sheet -- <video-or-dir> [out.jpg]');
  process.exit(1);
}

fs.mkdirSync(path.dirname(out), { recursive: true });

const input = fs.statSync(src).isDirectory()
  ? path.join(src, '*.mov')
  : src;

execSync(
  `ffmpeg -hide_banner -y -i "${input}" -vf "fps=1/2,scale=480:-1,tile=4x4" -frames:v 1 "${out}"`,
  { stdio: 'inherit', shell: '/bin/bash' },
);

console.log(`Contact sheet: ${out}`);