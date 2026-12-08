import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { CURSOR_INIT_SCRIPT } from './cursor.js';

/** Load-bearing capture geometry — see product-launch-video SKILL non-negotiables. */
export const CAPTURE_VIEWPORT = { width: 1280, height: 720 } as const;

export const CHROMIUM_ARGS = [
  '--force-device-scale-factor=2',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--disable-gpu-compositing',
] as const;

export type CaptureContext = {
  browser: Browser;
  context: BrowserContext;
  page: Page;
};

export async function launchCapture(videoDir: string): Promise<CaptureContext> {
  const browser = await chromium.launch({
    headless: true,
    args: [...CHROMIUM_ARGS],
  });

  const context = await browser.newContext({
    viewport: CAPTURE_VIEWPORT,
    deviceScaleFactor: 0,
    recordVideo: {
      dir: videoDir,
      size: { width: CAPTURE_VIEWPORT.width * 2, height: CAPTURE_VIEWPORT.height * 2 },
    },
  });

  await context.addInitScript(CURSOR_INIT_SCRIPT);

  const page = await context.newPage();
  return { browser, context, page };
}