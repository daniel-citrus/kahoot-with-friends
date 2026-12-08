import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchCapture } from './driver.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, 'captures', '_checks');
fs.mkdirSync(outDir, { recursive: true });

const { browser, context, page } = await launchCapture(outDir);

const markup = `data:text/html,${encodeURIComponent(`
<!DOCTYPE html><html><body style="margin:0;background:#111">
  <div style="position:fixed;left:0;top:0;width:40px;height:40px;background:#f0f"></div>
  <div style="position:fixed;right:0;bottom:0;width:40px;height:40px;background:#0ff"></div>
  <p style="color:#fff;font:24px monospace;padding:2rem">geometry check — corners magenta / cyan</p>
</body></html>
`)}`;

await page.goto(markup);
await page.waitForTimeout(500);
const shot = path.join(outDir, 'geometry.png');
await page.screenshot({ path: shot, fullPage: false });

await context.close();
await browser.close();

console.log(`Wrote ${shot}. Expect 2560×1440 effective (2× DPR). Open the PNG and verify crisp corners.`);