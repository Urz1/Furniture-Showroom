import { expect, test, type Page } from '@playwright/test';

/** Stage 3 acceptance checkpoints inside the forest chapter. */
const CHECKPOINTS = [0, 0.06, 0.12, 0.17];
const TIERS = ['high', 'low'] as const;

interface ForestWindow {
  __story?: {
    state: { ready: boolean; progress: number; snapCamera: boolean; chapterId: string };
    lenis: { scrollTo: (y: number, o: { immediate: boolean; force: boolean }) => void };
  };
  __debugStats?: { calls: number; triangles: number; frames: number };
}

function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning')
      problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  return problems;
}

/** Waits until n more frames have rendered (the software renderer is slow, so count frames). */
async function waitFrames(page: Page, n: number) {
  const start = await page.evaluate(() => (window as ForestWindow).__debugStats?.frames ?? 0);
  await page.waitForFunction(
    ([start, n]) => ((window as ForestWindow).__debugStats?.frames ?? 0) >= start! + n!,
    [start, n],
    { timeout: 120_000, polling: 200 },
  );
}

/**
 * Jump to p without smooth scrolling (each software-rendered forest frame is slow, so frame-based
 * smoothing would take minutes), then snap the camera there and let it render.
 */
async function goTo(page: Page, p: number) {
  await page.evaluate((p) => {
    // The story spans the spacer only (the contact section follows it).
    const max =
      document.querySelector<HTMLElement>('[data-story-spacer]')!.offsetHeight - window.innerHeight;
    (window as ForestWindow).__story!.lenis.scrollTo(Math.round(p * max), {
      immediate: true,
      force: true,
    });
  }, p);
  await page.waitForFunction(
    (p) => Math.abs((window as ForestWindow).__story!.state.progress - p) < 0.002,
    p,
    { timeout: 120_000, polling: 200 },
  );
  await page.evaluate(() => {
    (window as ForestWindow).__story!.state.snapCamera = true;
  });
  // A few frames for the snap, story-line fades and the environment map.
  await waitFrames(page, 4);
}

test.describe('forest at dawn', () => {
  test.describe.configure({ mode: 'serial', timeout: 600_000 });

  for (const tier of TIERS) {
    test(`checkpoints on ${tier} tier: screenshots, budgets, clean console`, async ({ page }) => {
      const problems = watchConsole(page);
      await page.goto(`/?tier=${tier}`);
      await page.waitForFunction(
        () => (window as ForestWindow).__story?.state.ready === true,
        null,
        {
          timeout: 120_000,
        },
      );
      await expect(page.locator('.poster')).toHaveAttribute('data-hidden', 'true', {
        timeout: 120_000,
      });
      const stats: { p: number; calls: number; triangles: number }[] = [];
      for (const p of CHECKPOINTS) {
        await goTo(page, p);
        expect(await page.evaluate(() => (window as ForestWindow).__story!.state.chapterId)).toBe(
          'forest',
        );
        const s = await page.evaluate(() => (window as ForestWindow).__debugStats!);
        stats.push({ p, calls: s.calls, triangles: s.triangles });
        await page.screenshot({
          path: `e2e/screenshots/forest-${tier}-p${String(p).replace('.', '_')}.png`,
        });
      }
      console.info(`forest ${tier}:`, JSON.stringify(stats));
      for (const s of stats) {
        expect(s.calls).toBeLessThan(150);
        expect(s.triangles).toBeLessThan(750_000);
      }
      expect(problems).toEqual([]);
    });
  }
});
