import { expect, test } from '@playwright/test';
import { STREAMING } from '../src/three/config';

/** The poster holds until the first scene settles, or STREAMING.settleTimeoutSeconds at the
 *  latest; software WebGL never runs smooth frames, so it always waits that long (and loads
 *  slowly when another worker is rendering too). */
const POSTER_TIMEOUT = (STREAMING.settleTimeoutSeconds + 30) * 1000;

/** These specs test the scroll engine and poster, not the forest's look (forest.spec.ts does). */
const ENGINE_URL = '/?skipScenes=forest';

test('home shows the poster, then the WebGL canvas, with a clean console', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning')
      problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));

  await page.goto(ENGINE_URL);

  // The poster is server-rendered, so it is present before any JS runs.
  await expect(page.locator('.poster')).toBeAttached();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // The lazy 3D chunk mounts the canvas, then the poster fades out.
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.poster')).toHaveAttribute('data-hidden', 'true', {
    timeout: POSTER_TIMEOUT,
  });

  const hasWebGL2 = await canvas.evaluate((el: HTMLCanvasElement) => {
    // R3F already owns a webgl2 context; getContext returns it rather than creating a new one.
    return el.getContext('webgl2') !== null;
  });
  expect(hasWebGL2).toBe(true);

  await page.screenshot({ path: 'e2e/screenshots/home.png' });
  expect(problems).toEqual([]);
});

test('?tier=low is honoured', async ({ page }) => {
  await page.goto('/?tier=low&debug');
  await expect(page.locator('canvas')).toBeVisible({ timeout: 20_000 });
  // leva renders the debug panel with the forced tier.
  await expect(page.getByText('override')).toBeVisible({ timeout: 10_000 });
});
