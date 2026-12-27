import { expect, test, type Page } from '@playwright/test';
import { STREAMING } from '../src/three/config';

/** The poster holds until the first scene settles, or STREAMING.settleTimeoutSeconds at the
 *  latest; software WebGL never runs smooth frames, so it always waits that long (and loads
 *  slowly when another worker is rendering too). */
const POSTER_TIMEOUT = (STREAMING.settleTimeoutSeconds + 30) * 1000;

/** These specs test the scroll engine and poster, not the forest's look (forest.spec.ts does). */
// Low tier: this checks the scroll engine, not the look; software-rendered macro DoF frames are
// too slow for the damped camera to settle in time.
const ENGINE_URL = '/?skipScenes=forest&tier=low';

/** Progress checkpoints for screenshots (acceptance criteria). */
const CHECKPOINTS = [0, 0.2, 0.4, 0.6, 0.8, 1];

type Vec = [number, number, number];

/** Minimal shape of window.__story exposed by the scroll engine under webdriver / ?debug. */
interface V3 {
  toArray(): Vec;
}
interface StoryWindow {
  __story?: {
    /** Where the engine comes to rest from p (the showroom walk snaps to a room's stop). */
    restingProgress: (p: number) => number;
    state: {
      ready: boolean;
      progress: number;
      chapterId: string;
      camera: { position: V3; target: { position: V3 }; settled: boolean };
    };
  };
}
interface Snapshot {
  progress: number;
  chapterId: string;
  camera: Vec;
  target: Vec;
  settled: boolean;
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

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const s = (window as unknown as StoryWindow).__story!.state;
    return {
      progress: s.progress,
      chapterId: s.chapterId,
      camera: s.camera.position.toArray(),
      target: s.camera.target.position.toArray(),
      settled: s.camera.settled,
    };
  });
}

async function waitReady(page: Page) {
  await page.waitForFunction(
    () => (window as unknown as StoryWindow).__story?.state.ready === true,
    null,
    {
      timeout: 30_000,
    },
  );
  await expect(page.locator('.poster')).toHaveAttribute('data-hidden', 'true', {
    timeout: POSTER_TIMEOUT,
  });
}

/** Real native scroll to a progress value, then wait until progress and camera have settled
 *  (inside the showroom walk the scroll softly snaps to the nearest room's stop). */
async function scrollToProgress(page: Page, p: number) {
  await page.evaluate((p) => {
    // The story spans the spacer only (the contact section follows it).
    const max =
      document.querySelector<HTMLElement>('[data-story-spacer]')!.offsetHeight - window.innerHeight;
    window.scrollTo(0, Math.round(p * max));
  }, p);
  await page.waitForFunction(
    (p) => {
      const story = (window as unknown as StoryWindow).__story!;
      const s = story.state;
      return Math.abs(s.progress - story.restingProgress(p)) < 0.002 && s.camera.settled;
    },
    p,
    { timeout: 150_000, polling: 100 },
  );
}

const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test.describe('story engine', () => {
  // Each checkpoint waits for a weighted (damped) camera flight to fully settle. A small viewport
  // keeps software-rendered frames fast enough for that (the look is checked by the scene specs).
  test.describe.configure({ mode: 'serial', timeout: 900_000 });
  test.use({ viewport: { width: 640, height: 360 } });

  test('flies through every checkpoint, screenshots each, clean console', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto(ENGINE_URL);
    await waitReady(page);
    const chapters: string[] = [];
    for (const p of CHECKPOINTS) {
      await scrollToProgress(page, p);
      const s = await snapshot(page);
      chapters.push(s.chapterId);
      expect(dist(s.camera, s.target)).toBeLessThan(0.01);
      await page.screenshot({ path: `e2e/screenshots/story-p${String(p).replace('.', '_')}.png` });
    }
    expect(chapters).toEqual(['forest', 'grain', 'workshop', 'tableReveal', 'showroom', 'city']);
    expect(problems).toEqual([]);
  });

  test('scrolling back up reverses exactly', async ({ page }) => {
    await page.goto(ENGINE_URL);
    await waitReady(page);
    await scrollToProgress(page, 0.45);
    const down = await snapshot(page);
    await scrollToProgress(page, 0.9);
    await scrollToProgress(page, 0.45);
    const back = await snapshot(page);
    expect(back.progress).toBeCloseTo(down.progress, 3);
    expect(dist(back.target, down.target)).toBeLessThan(1e-3);
    expect(dist(back.camera, down.camera)).toBeLessThan(0.01);
  });

  test('reloading mid-page restores the camera position', async ({ page }) => {
    await page.goto(ENGINE_URL);
    await waitReady(page);
    await scrollToProgress(page, 0.5);
    const before = await snapshot(page);
    await page.reload();
    await waitReady(page);
    await page.waitForFunction(
      () => (window as unknown as StoryWindow).__story!.state.camera.settled,
      null,
      {
        timeout: 10_000,
      },
    );
    const after = await snapshot(page);
    expect(after.progress).toBeCloseTo(before.progress, 2);
    expect(dist(after.camera, before.camera)).toBeLessThan(0.05);
  });

  test('resizing keeps the story position in sync', async ({ page }) => {
    await page.goto(ENGINE_URL);
    await waitReady(page);
    await scrollToProgress(page, 0.7);
    const before = await snapshot(page);
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.waitForTimeout(600);
    await page.waitForFunction(
      () => (window as unknown as StoryWindow).__story!.state.camera.settled,
      null,
      {
        timeout: 10_000,
      },
    );
    const after = await snapshot(page);
    expect(after.progress).toBeCloseTo(before.progress, 2);
    expect(dist(after.target, before.target)).toBeLessThan(0.05);
  });

  test('"Skip the story" lands at the showroom', async ({ page }) => {
    await page.goto(ENGINE_URL);
    await waitReady(page);
    await page.getByRole('button', { name: 'Skip the story' }).click();
    await page.waitForFunction(
      () => (window as unknown as StoryWindow).__story!.state.chapterId === 'showroom',
      null,
      {
        timeout: 10_000,
      },
    );
    const s = await snapshot(page);
    expect(s.progress).toBeCloseTo(0.62, 2);
  });
});
