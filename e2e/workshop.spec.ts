import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 5 acceptance: the workshop's first half (0.26-0.42).
 * - Screenshots at 0.28 (plank on the bench), 0.32 (saw starting), 0.36 (mid-cut, sawdust), 0.40.
 * - Loading or jumping into the middle of the cut throws no sawdust (no burst).
 * - When scrolling stops, the blade and the sawdust stop at once.
 * - Scrolling back un-cuts and throws nothing.
 * - Budgets and a clean console on high and low; particle counts reported per tier.
 */
const CHECKPOINTS = [0.28, 0.32, 0.36, 0.4] as const;
/** Mid-cut point the page jumps to straight after load. */
const JUMP_P = 0.34;
/** Small scroll steps through the cut, like a slow scroll (progress per step). */
const SAW_STEP = 0.0025;
/** Frames to watch for motion after scrolling stops. */
const HOLD_FRAMES = 5;

interface StoryWindow {
  __story?: {
    state: { ready: boolean; progress: number; snapCamera: boolean };
    lenis: { scrollTo: (y: number, o: { immediate: boolean; force: boolean }) => void };
  };
  __debugStats?: {
    calls: number;
    triangles: number;
    frames: number;
    sawdustEmitted: number;
    sprayLevel: number;
    bladeX: number;
  };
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

const stats = (page: Page) => page.evaluate(() => ({ ...(window as StoryWindow).__debugStats! }));

async function waitFrames(page: Page, n: number) {
  const start = (await stats(page)).frames;
  await page.waitForFunction(
    ([start, n]) => ((window as StoryWindow).__debugStats?.frames ?? 0) >= start! + n!,
    [start, n],
    { timeout: 180_000, polling: 200 },
  );
}

async function goTo(page: Page, p: number, frames = 4) {
  await page.evaluate((p) => {
    // The story spans the spacer only (the contact section follows it).
    const max =
      document.querySelector<HTMLElement>('[data-story-spacer]')!.offsetHeight - window.innerHeight;
    (window as StoryWindow).__story!.lenis.scrollTo(Math.round(p * max), {
      immediate: true,
      force: true,
    });
  }, p);
  await page.waitForFunction(
    (p) => Math.abs((window as StoryWindow).__story!.state.progress - p) < 0.002,
    p,
    { timeout: 120_000, polling: 200 },
  );
  await page.evaluate(() => {
    (window as StoryWindow).__story!.state.snapCamera = true;
  });
  await waitFrames(page, frames);
}

/** Walks from a to b in small steps, one or two rendered frames each (a slow scroll). */
/** Scrolls from a to b in saw steps; returns the highest filmed-spray level seen on the way. */
async function scrollThrough(page: Page, a: number, b: number): Promise<number> {
  const n = Math.max(1, Math.round(Math.abs(b - a) / SAW_STEP));
  let spray = 0;
  for (let i = 1; i <= n; i++) {
    await goTo(page, a + ((b - a) * i) / n, 1);
    spray = Math.max(spray, (await stats(page)).sprayLevel);
  }
  return spray;
}

async function open(page: Page, tier: string) {
  await page.goto(`/?tier=${tier}`);
  await page.waitForFunction(() => (window as StoryWindow).__story?.state.ready === true, null, {
    timeout: 180_000,
  });
  await expect(page.locator('.poster')).toHaveAttribute('data-hidden', 'true', {
    timeout: 180_000,
  });
}

test.describe('workshop: plank, clamps, saw', () => {
  test.describe.configure({ mode: 'serial', timeout: 1_800_000 });

  for (const tier of ['high', 'low'] as const) {
    test(`saw on ${tier} tier: checkpoints, no burst, stops, reverses`, async ({ page }) => {
      const problems = watchConsole(page);
      await open(page, tier);

      // Jump straight into the cut: nothing is thrown.
      await goTo(page, JUMP_P);
      await waitFrames(page, HOLD_FRAMES);
      expect((await stats(page)).sawdustEmitted, 'sawdust burst on jump').toBe(0);

      const report: Record<string, unknown>[] = [];
      const shoot = async (p: number) => {
        await waitFrames(page, 2);
        const s = await stats(page);
        await page.screenshot({ path: `e2e/screenshots/workshop-${tier}-${p.toFixed(2)}.png` });
        report.push({
          p,
          calls: s.calls,
          triangles: s.triangles,
          emitted: s.sawdustEmitted,
          spray: s.sprayLevel,
        });
        expect(s.calls).toBeLessThan(150);
        expect(s.triangles).toBeLessThan(750_000);
      };

      await goTo(page, CHECKPOINTS[0]);
      await shoot(CHECKPOINTS[0]);
      await scrollThrough(page, CHECKPOINTS[0], CHECKPOINTS[1]);
      await shoot(CHECKPOINTS[1]);
      const before = (await stats(page)).sawdustEmitted;
      const sprayPeak = await scrollThrough(page, CHECKPOINTS[1], CHECKPOINTS[2]);
      const during = (await stats(page)).sawdustEmitted;
      expect(during, 'sawing throws sawdust').toBeGreaterThan(before);
      expect(sprayPeak, 'filmed spray plays while cutting').toBeGreaterThan(0.05);

      // Scrolling stops: the blade holds still and no more sawdust is thrown.
      const held = await stats(page);
      await waitFrames(page, HOLD_FRAMES);
      const after = await stats(page);
      expect(after.bladeX, 'blade moved after scrolling stopped').toBe(held.bladeX);
      expect(after.sawdustEmitted, 'sawdust after scrolling stopped').toBe(held.sawdustEmitted);
      // The spray releases over ~0.35 s (WORKSHOP.elements.spray.release): it dies away, never cuts.
      await page.waitForTimeout(1500);
      expect((await stats(page)).sprayLevel, 'spray dies away when scrolling stops').toBeLessThan(
        0.05,
      );
      await shoot(CHECKPOINTS[2]);

      // Scrolling back: the blade returns, nothing is thrown.
      const back = after.sawdustEmitted;
      const backPeak = await scrollThrough(page, CHECKPOINTS[2], CHECKPOINTS[1] + 0.01);
      const reversed = await stats(page);
      expect(reversed.sawdustEmitted, 'sawdust while scrolling back').toBe(back);
      expect(backPeak, 'no spray while scrolling back').toBeLessThan(0.05);
      expect(reversed.bladeX).toBeGreaterThan(after.bladeX);

      await goTo(page, CHECKPOINTS[3]);
      await shoot(CHECKPOINTS[3]);

      console.info(`workshop ${tier}: thrown ${back};`, JSON.stringify(report));
      expect(problems).toEqual([]);
    });
  }
});
