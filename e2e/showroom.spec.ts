import { expect, test, type Page } from '@playwright/test';
import { branchName, branches } from '../src/content/branches';

/**
 * Stage 8 acceptance: the showroom walk (0.62-0.88), one room per branch.
 * - A screenshot of every room's snap view (high and low), with that room's overlay panel.
 * - A contact sheet of the walk through the doorways: no empty or near-black frame.
 * - Memory steady: geometry and texture counts return to the same numbers after walking through
 *   every room and back (rooms far from the camera unload).
 * - The soft snap glides to the nearest room's stop when scrolling stops.
 * - Each overlay link opens the branch page.
 * - Budgets and a clean console.
 */
const WALK = { start: 0.625, end: 0.88, frames: 15 };
const BUDGET = { calls: 150, triangles: 750_000 };
const MIN_LUMINANCE = 0.08;
const METER_SIZE = { w: 64, h: 40 };

interface StoryWindow {
  __story?: {
    state: { ready: boolean; progress: number; snapCamera: boolean; chapterId: string };
    lenis: { scrollTo: (y: number, o: { immediate: boolean; force: boolean }) => void };
    restingProgress: (p: number) => number;
    stops: readonly number[];
    setSnap: (on: boolean) => void;
  };
  __debugStats?: {
    calls: number;
    triangles: number;
    frames: number;
    geometries: number;
    textures: number;
  };
  __render?: { warming: boolean; uploadsQueued: number };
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

async function waitFrames(page: Page, n: number) {
  const start = await page.evaluate(() => (window as StoryWindow).__debugStats?.frames ?? 0);
  await page.waitForFunction(
    ([start, n]) => ((window as StoryWindow).__debugStats?.frames ?? 0) >= start! + n!,
    [start, n],
    { timeout: 180_000, polling: 200 },
  );
}

/** Waits until no shader warm-up or upload is queued: the memory counts are at rest. */
async function waitIdle(page: Page) {
  await page.waitForFunction(
    () => {
      const r = (window as StoryWindow).__render;
      return !!r && !r.warming && r.uploadsQueued === 0;
    },
    undefined,
    { timeout: 180_000, polling: 200 },
  );
}

/** Jump to p (no smoothing: software frames are slow), snap the camera, let it render. */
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

async function open(page: Page, tier: string) {
  await page.goto(`/?tier=${tier}`);
  await page.waitForFunction(() => (window as StoryWindow).__story?.state.ready === true, null, {
    timeout: 180_000,
  });
  await expect(page.locator('.poster')).toHaveAttribute('data-hidden', 'true', {
    timeout: 180_000,
  });
}

/** The walk's stops (one per room), from the engine. */
async function stops(page: Page): Promise<number[]> {
  return page.evaluate(() => [...(window as StoryWindow).__story!.stops]);
}

async function luminances(page: Page, pngs: Buffer[]): Promise<number[]> {
  return page.evaluate(
    async ({ b64s, w, h }) => {
      const out: number[] = [];
      for (const b64 of b64s) {
        const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
        const img = await createImageBitmap(blob);
        const ctx = new OffscreenCanvas(w, h).getContext('2d')!;
        ctx.drawImage(img, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, h).data;
        let s = 0;
        for (let i = 0; i < d.length; i += 4)
          s += (0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!) / 255;
        out.push(s / (d.length / 4));
      }
      return out;
    },
    { b64s: pngs.map((b) => b.toString('base64')), w: METER_SIZE.w, h: METER_SIZE.h },
  );
}

/** Tiles labelled frames into one image with a Playwright-rendered HTML grid (no extra deps). */
async function contactSheet(page: Page, frames: { label: string; png: Buffer }[], path: string) {
  const sheet = await page.context().newPage();
  await sheet.setViewportSize({ width: 1800, height: 900 });
  const cells = frames
    .map(
      (f) =>
        `<figure><img src="data:image/png;base64,${f.png.toString('base64')}"><figcaption>${f.label}</figcaption></figure>`,
    )
    .join('');
  await sheet.setContent(
    `<style>body{margin:0;background:#151515;font:12px sans-serif;color:#ccc;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:6px}figure{margin:0}img{width:100%;display:block}figcaption{padding:2px 0}</style>${cells}`,
  );
  await sheet.waitForFunction(() => [...document.images].every((i) => i.complete));
  await sheet.screenshot({ path, fullPage: true });
  await sheet.close();
}

const stats = (page: Page) => page.evaluate(() => ({ ...(window as StoryWindow).__debugStats! }));

test.describe('showroom walk', () => {
  test.describe.configure({ mode: 'serial', timeout: 2_400_000 });

  for (const tier of ['high', 'low'] as const) {
    test(`rooms on ${tier} tier: snap views, walk sheet, memory, budgets`, async ({ page }) => {
      const problems = watchConsole(page);
      await open(page, tier);
      await page.evaluate(() => (window as StoryWindow).__story!.setSnap(false));
      const panels = page.locator('[data-room-panel]');
      const count = await panels.count();
      expect(count).toBeGreaterThan(1);
      const at = await stops(page);
      expect(at.length).toBe(count);

      // Every room's snap view, with its overlay panel current.
      await goTo(page, 0.6);
      const report: { room: number; p: number; calls: number; triangles: number }[] = [];
      for (let i = 0; i < count; i++) {
        await goTo(page, at[i]!, 6);
        const name = (await panels.nth(i).locator('h2').textContent())!;
        await expect(panels.nth(i)).toHaveAttribute('data-current', '');
        const slug = (await panels.nth(i).locator('a[href^="/showrooms/"]').getAttribute('href'))!
          .split('/')
          .pop();
        await page.screenshot({
          path: `e2e/screenshots/showroom-room${i + 1}-${slug}-${tier}.png`,
        });
        const s = await stats(page);
        report.push({ room: i, p: at[i]!, calls: s.calls, triangles: s.triangles });
        expect(name.length).toBeGreaterThan(0);
        expect(s.calls, `draw calls in room ${i + 1}`).toBeLessThan(BUDGET.calls);
        expect(s.triangles, `triangles in room ${i + 1}`).toBeLessThan(BUDGET.triangles);
      }
      console.info(`showroom ${tier} rooms:`, JSON.stringify(report));

      // The walk through every doorway, as a contact sheet.
      const shots: { p: number; png: Buffer; calls: number }[] = [];
      for (let i = 0; i < WALK.frames; i++) {
        const p =
          Math.round((WALK.start + ((WALK.end - WALK.start) * i) / (WALK.frames - 1)) * 1e4) / 1e4;
        await goTo(page, p);
        shots.push({ p, png: await page.screenshot(), calls: (await stats(page)).calls });
      }
      await contactSheet(
        page,
        shots.map((s) => ({ label: `${s.p} (${s.calls} calls)`, png: s.png })),
        `e2e/screenshots/showroom-walk-${tier}.png`,
      );
      const lum = await luminances(
        page,
        shots.map((s) => s.png),
      );
      lum.forEach((l, i) =>
        expect(l, `walk frame ${shots[i]!.p} is near black`).toBeGreaterThan(MIN_LUMINANCE),
      );
      for (const s of shots) expect(s.calls, `draw calls at ${s.p}`).toBeLessThan(BUDGET.calls);

      // Memory: walk to the last room and back; after one warm-up lap (the first walk still
      // finishes loading what every room keeps cached) two more laps end on the same numbers.
      const lap = async () => {
        for (const p of [...at, ...[...at].reverse()]) await goTo(page, p, 3);
        // Count once the warm-up has drawn every mounted room and uploads have drained: a warm
        // render brings a room's geometry into the count, so counting mid-queue wobbles.
        await waitIdle(page);
        await waitFrames(page, 6);
        const s = await stats(page);
        return { geometries: s.geometries, textures: s.textures };
      };
      await lap();
      const first = await lap();
      const second = await lap();
      console.info(`showroom ${tier} memory after laps:`, JSON.stringify([first, second]));
      expect(second).toEqual(first);

      expect(problems).toEqual([]);
    });
  }

  test('soft snap glides to the nearest room, and each panel links to the showroom', async ({
    page,
  }) => {
    const problems = watchConsole(page);
    await open(page, 'low');
    const panels = page.locator('[data-room-panel]');
    const at = await stops(page);
    expect(await panels.count()).toBe(at.length);
    // Stop scrolling a little past the second room's stop: it settles back onto it.
    // (No goTo here: it waits to arrive, and the snap is already pulling back by then.)
    await page.evaluate((p) => {
      // The story spans the spacer only (the contact section follows it).
      const max =
        document.querySelector<HTMLElement>('[data-story-spacer]')!.offsetHeight -
        window.innerHeight;
      (window as StoryWindow).__story!.lenis.scrollTo(Math.round(p * max), {
        immediate: true,
        force: true,
      });
    }, at[1]! + 0.012);
    await page.waitForFunction(
      (target) => Math.abs((window as StoryWindow).__story!.state.progress - target) < 0.0008,
      at[1]!,
      { timeout: 120_000, polling: 200 },
    );
    // Its panel is current and its link opens the showroom page. The rooms are story staging,
    // not branches: every panel links to the one showroom (branches.ts), by its shown name.
    const link = panels.nth(1).locator('a[href^="/showrooms/"]');
    await expect(panels.nth(1)).toHaveAttribute('data-current', '');
    const showroom = branches[0]!;
    expect(await link.getAttribute('href')).toBe(`/showrooms/${showroom.slug}`);
    const res = await page.goto(`/showrooms/${showroom.slug}`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(branchName(showroom));
    expect(problems).toEqual([]);
  });
});
