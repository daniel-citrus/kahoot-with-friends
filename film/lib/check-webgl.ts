import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchCapture } from './driver.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, 'captures', '_checks');
fs.mkdirSync(outDir, { recursive: true });

const { browser, context, page } = await launchCapture(outDir);

await page.goto('https://get.webgl.org/');
await page.waitForTimeout(2000);

const pixels = await page.evaluate(() => {
  const canvas = document.querySelector('canvas');
  if (!canvas) return { ok: false, reason: 'no canvas' };
  const gl = canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl');
  if (!gl) return { ok: false, reason: 'no webgl context' };
  const read = (gl as WebGLRenderingContext).readPixels(
    0,
    0,
    1,
    1,
    (gl as WebGLRenderingContext).RGBA,
    (gl as WebGLRenderingContext).UNSIGNED_BYTE,
    new Uint8Array(4),
  );
  void read;
  return { ok: true, vendor: (gl as WebGLRenderingContext).getParameter((gl as WebGLRenderingContext).VENDOR) };
});

const shot = path.join(outDir, 'webgl.png');
await page.screenshot({ path: shot });

await context.close();
await browser.close();

console.log('WebGL check:', pixels);
console.log(`Screenshot: ${shot}`);
if (!pixels.ok) process.exit(1);