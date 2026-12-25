import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 6 acceptance: exploded view, orbit, assembly and oiling (0.40-0.55).
 * - Screenshots at 0.44 (exploded), 0.48 (orbit default), 0.52 (assembled), 0.55 (oiled macro),
 *   plus 0.53 (oil mid-stroke) for review.
 * - The orbit never fights the scroll: dragging moves the camera but not the story, and the next
 *   scroll brings the camera back to the rail.
 * - "Drag to look around" shows once.
 * - Budgets and a clean console on high and low.
 */
const CHECKPOINTS = [0.44, 0.48, 0.52, 0.53, 0.55] as const;
/** Inside the orbit hold, where the drag test runs. */
const ORBIT_P = 0.465;
/** Small scroll after the drag (progress). */
const NUDGE = 0.001;
/** Drag distance (CSS px) and the camera travel it must cause at least (m). */
const DRAG_PX = 260;
const MIN_ORBIT_TRAVEL = 0.3;
/** How close the camera must come back to the rail after the scroll (m). */
const RAIL_TOLERANCE = 0.05;
const BUDGET = { calls: 150, triangles: 750_000 };

type Vec = [number, number, number];

interface StoryWindow {
  __story?: {
    state: {
      ready: boolean;
      progress: number;
      snapCamera: boolean;
      camera: { settled: boolean };
    };
    lenis: { scrollTo: (y: number, o: { immediate: boolean; force: boolean }) => void };
  };
  __debugStats?: { calls: number; triangles: number; frames: number };
  __debugScene?: {
    __r3f: { root: { getState: () => { camera: { position: { toArray: () => Vec } } } } };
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
const cameraAt = (page: Page) =>
  page.evaluate(() =>
    (window as StoryWindow).__debugScene!.__r3f.root.getState().camera.position.toArray(),
  );
const progress = (page: Page) =>
  page.evaluate(() => (window as StoryWindow).__story!.state.progress);
const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

async function waitFrames(page: Page, n: number) {
  const start = (await stats(page)).frames;
  await page.waitForFunction(
    ([start, n]) => ((window as StoryWindow).__debugStats?.frames ?? 0) >= start! + n!,
    [start, n],
    { timeout: 180_000, polling: 200 },
  );
}

async function scrollTo(page: Page, p: number) {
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
    (p) => Math.abs((window as StoryWindow).__story!.state.progress - p) < 0.0005,
    p,
    { timeout: 120_000, polling: 200 },
  );
}

async function goTo(page: Page, p: number, frames = 4) {
  await scrollTo(page, p);
  await page.evaluate(() => {
    (window as StoryWindow).__story!.state.snapCamera = true;
  });
  await waitFrames(page, frames);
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

test.describe('workshop: explode, orbit, assemble, oil', () => {
  test.describe.configure({ mode: 'serial', timeout: 1_800_000 });

  for (const tier of ['high', 'low'] as const) {
    test(`assembly on ${tier} tier: checkpoints, orbit, budgets`, async ({ page }) => {
      const problems = watchConsole(page);
      await open(page, tier);
      const report: { p: number; calls: number; triangles: number }[] = [];

      // Walk in from the end of the cut so every part has flown its path once.
      await goTo(page, 0.4);
      await goTo(page, CHECKPOINTS[0]);
      await page.screenshot({ path: `e2e/screenshots/assembly-${tier}-0_44.png` });
      report.push({ p: CHECKPOINTS[0], ...(await stats(page)) });

      // Orbit hold: the hint shows once, a drag moves the camera and never the story.
      await goTo(page, ORBIT_P);
      await expect(page.locator('[data-orbit-hint]')).toHaveAttribute('data-visible', '');
      const rail = await cameraAt(page);
      const before = await progress(page);
      const view = page.viewportSize()!;
      await page.mouse.move(view.width * 0.6, view.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(view.width * 0.6 - DRAG_PX, view.height * 0.5, { steps: 8 });
      await page.mouse.up();
      await waitFrames(page, 6);
      expect(await progress(page), 'the drag moved the story').toBeCloseTo(before, 5);
      const orbited = await cameraAt(page);
      expect(dist(orbited, rail)).toBeGreaterThan(MIN_ORBIT_TRAVEL);

      // The next scroll returns the camera to the rail.
      await scrollTo(page, ORBIT_P + NUDGE);
      await page.waitForFunction(
        () => (window as StoryWindow).__story!.state.camera.settled,
        null,
        {
          timeout: 180_000,
          polling: 200,
        },
      );
      expect(dist(await cameraAt(page), rail)).toBeLessThan(RAIL_TOLERANCE);
      await expect(page.locator('[data-orbit-hint]')).not.toHaveAttribute('data-visible', '');

      for (const p of CHECKPOINTS.slice(1)) {
        await goTo(page, p);
        await page.screenshot({
          path: `e2e/screenshots/assembly-${tier}-${String(p).replace('.', '_')}.png`,
        });
        report.push({ p, ...(await stats(page)) });
      }

      for (const r of report) {
        expect(r.calls, `draw calls at ${r.p}`).toBeLessThan(BUDGET.calls);
        expect(r.triangles, `triangles at ${r.p}`).toBeLessThan(BUDGET.triangles);
      }
      console.info(
        `assembly ${tier}:`,
        JSON.stringify(report.map(({ p, calls, triangles }) => ({ p, calls, triangles }))),
      );
      expect(problems).toEqual([]);
    });
  }
});
