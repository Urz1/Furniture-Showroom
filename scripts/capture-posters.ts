/**
 * Captures the poster stills (public/posters/forest-*.{avif,webp}): the story's real first frame,
 * at progress 0, as the canvas draws it, one landscape and one portrait. src/ui/Poster.tsx shows
 * them the instant the page arrives, so the forest is on screen long before the 3D has loaded,
 * and the canvas then fades in over the same picture.
 *
 *   npm run build && npm run start   (another terminal)
 *   npm run posters:forest [base url, default http://localhost:3000]
 *
 * Re-run whenever the opening of the forest changes (camera, plates, grade).
 */
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { POSTERS } from '../src/ui/posterConfig';

const base = process.argv[2] ?? 'http://localhost:3000';

async function capture(view: (typeof POSTERS.views)[number]) {
  // Software WebGL, as the e2e tests use, so it runs on machines without a GPU.
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({
    viewport: { width: view.width, height: view.height },
    deviceScaleFactor: view.scale,
  });
  await page.goto(`${base}/?tier=${view.tier}`);
  await page.locator('.poster[data-hidden="true"]').waitFor({ state: 'attached', timeout: 180_000 });
  // Let the camera settle and the mist drift in.
  await page.waitForTimeout(POSTERS.settleMs);
  // Only the canvas: no header, lines, progress or labels.
  await page.addStyleTag({
    content:
      'body * { visibility: hidden !important; } .scene-canvas, .scene-canvas * { visibility: visible !important; }',
  });
  await page.waitForTimeout(500);
  const png = await page.screenshot({ type: 'png' });
  await browser.close();
  const image = sharp(png).resize({ width: view.outWidth });
  const out = `public/posters/${view.name}`;
  await image.clone().avif({ quality: POSTERS.avifQuality, effort: 6 }).toFile(`${out}.avif`);
  await image.clone().webp({ quality: POSTERS.webpQuality }).toFile(`${out}.webp`);
  console.log(`${out}.avif / .webp`);
}

for (const view of POSTERS.views) await capture(view);
