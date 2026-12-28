import { expect, test, type Page } from '@playwright/test';

/**
 * Client mode (Maika Furniture): the brand swap leaves no raw [[FILL]] marker and no trace of the
 * old demo brand on any page, every page stays noindex until sign-off, and the story still plays.
 * Screenshots at a few story checkpoints (wordmark, workshop diagram, showroom, city end).
 */

type BrandWindow = Window & {
  __story?: {
    state: { ready: boolean; progress: number; snapCamera: boolean };
    lenis: { scrollTo: (y: number, o: { immediate: boolean; force: boolean }) => void };
    setSnap: (on: boolean) => void;
  };
  __debugStats?: { frames: number };
};

/** Story checkpoints to photograph: [name, progress]. */
const CHECKPOINTS: [string, number][] = [
  ['forest', 0.02],
  ['diagram', 0.45],
  ['showroom', 0.64],
  ['showroom-walk', 0.7],
  ['city', 1],
];

async function noLeaks(page: Page) {
  const html = await page.content();
  expect(html).not.toMatch(/tidwood/i);
  expect(await page.locator('body').innerText()).not.toContain('[[FILL');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
}

async function jump(page: Page, p: number) {
  await page.evaluate((p) => {
    const spacer = document.querySelector<HTMLElement>('[data-story-spacer]')!;
    const max = spacer.offsetHeight - window.innerHeight;
    (window as BrandWindow).__story!.lenis.scrollTo(Math.round(p * max), {
      immediate: true,
      force: true,
    });
  }, p);
  await page.waitForFunction(
    (p) => Math.abs((window as BrandWindow).__story!.state.progress - p) < 0.002,
    p,
    { timeout: 120_000 },
  );
  await page.evaluate(() => ((window as BrandWindow).__story!.state.snapCamera = true));
  const start = await page.evaluate(() => (window as BrandWindow).__debugStats?.frames ?? 0);
  await page.waitForFunction(
    (s) => ((window as BrandWindow).__debugStats?.frames ?? 0) >= s + 6,
    start,
    { timeout: 180_000, polling: 200 },
  );
}

test.describe('client mode: Maika Furniture', () => {
  test.setTimeout(600_000);

  test('story: brand name, no markers, no old brand, noindex', async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
    });
    await page.goto('/?tier=low');
    await expect(page).toHaveTitle(/Maika Furniture/);
    await page.waitForFunction(() => (window as BrandWindow).__story?.state.ready === true, null, {
      timeout: 180_000,
    });
    await expect(page.locator('.poster')).toHaveAttribute('data-hidden', 'true', {
      timeout: 180_000,
    });
    await page.evaluate(() => (window as BrandWindow).__story!.setSnap(false));
    await noLeaks(page);
    for (const [name, p] of CHECKPOINTS) {
      await jump(page, p);
      await page.screenshot({ path: `e2e/screenshots/brand-${name}.png` });
    }
    expect(problems).toEqual([]);
  });

  test('showroom page: only known facts, no markers', async ({ page }) => {
    await page.goto('/showrooms/showroom');
    // Named after its Google listing (src/content/branches.ts).
    await expect(page.locator('h1')).toHaveText('Maika Furniture');
    await noLeaks(page);
    await page.screenshot({ path: 'e2e/screenshots/brand-showroom-page.png', fullPage: true });
  });
});
