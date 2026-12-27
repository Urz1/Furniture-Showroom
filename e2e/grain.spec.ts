import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 4 acceptance: the dive from the hero tree into its rings and out as a plank (0.16-0.30).
 * - A contact sheet of 15 evenly spaced frames per tier (e2e/screenshots/grain-contact-*.png).
 * - A jump meter over finer steps: no black/empty frame, no flash, no sudden change.
 * - Grain match: in the hand-over, the forest and the workshop show the same wood.
 * - Display targets look exactly like the screen (the forest look is preserved off-screen).
 */
const START = 0.16;
const END = 0.3;
const CONTACT_FRAMES = 15;
/** Jump meter step on every tier: the limits below are per this much scroll (the contact frames
 *  are every other one of these). */
const FINE_STEP = 0.005;
/** Hand-over midpoint (HANDOVER.high in timeline.ts). */
const HANDOVER_MID = 0.243;
/** Forest frame used to compare the direct and off-screen paths (fog, shafts, mist; no sway). */
const EQUIVALENCE_P = 0.165;
/** Size the frames are reduced to before measuring (low-frequency change only, like the eye). */
const METER_SIZE = { w: 64, h: 40 };

const LIMITS = {
  /** Mean luminance below this = an empty/black frame. */
  minLuminance: 0.04,
  /** Mean luminance change between neighbouring frames above this = a flash. */
  maxLuminanceStep: 0.08,
  /** Mean absolute colour change (reduced frames) between neighbours above this = a jump. */
  maxStep: 0.16,
  /** Forest vs workshop at the hand-over midpoint (reduced frames, centre region). */
  maxGrainMismatch: 0.05,
  /**
   * Direct vs display-target render of the same forest frame, beyond the frame-to-frame noise of
   * the animated mist and light shafts (measured each run from two direct frames).
   */
  pathMismatchOverNoise: 1.25,
  /** Allowed on top of that noise. Since the forest became still photo plates two direct frames
   *  are identical (noise 0), so this alone is the limit: the paths measure 1.2-1.4/255 apart
   *  on average there, under a code value and a half, which nobody can see. */
  pathMismatchSlack: 1.5 / 255,
};

interface StoryWindow {
  __story?: {
    state: { ready: boolean; progress: number; snapCamera: boolean; chapterId: string };
    lenis: { scrollTo: (y: number, o: { immediate: boolean; force: boolean }) => void };
  };
  __debugStats?: { calls: number; triangles: number; frames: number };
  __render?: {
    passes: number;
    mode: string;
    mask: number;
    forceWorld: string | null;
    forceOffscreen: boolean;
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

async function waitFrames(page: Page, n: number) {
  const start = await page.evaluate(() => (window as StoryWindow).__debugStats?.frames ?? 0);
  await page.waitForFunction(
    ([start, n]) => ((window as StoryWindow).__debugStats?.frames ?? 0) >= start! + n!,
    [start, n],
    { timeout: 180_000, polling: 200 },
  );
}

/** Jump to p (no smoothing: software frames are slow), snap the camera, let it render. */
async function goTo(page: Page, p: number) {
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
  await waitFrames(page, 4);
}

async function setHook(page: Page, hook: { forceWorld?: string | null; forceOffscreen?: boolean }) {
  await page.evaluate((hook) => Object.assign((window as StoryWindow).__render!, hook), hook);
  await waitFrames(page, 3);
}

/** Decodes PNGs in the browser into reduced RGB arrays (0..1). */
async function reduce(page: Page, pngs: Buffer[], crop = 1): Promise<number[][]> {
  return page.evaluate(
    async ({ b64s, w, h, crop }) => {
      const out: number[][] = [];
      for (const b64 of b64s) {
        const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
        const img = await createImageBitmap(blob);
        const ctx = new OffscreenCanvas(w, h).getContext('2d')!;
        const cw = img.width * crop;
        const ch = img.height * crop;
        ctx.drawImage(img, (img.width - cw) / 2, (img.height - ch) / 2, cw, ch, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        const rgb: number[] = [];
        for (let i = 0; i < data.length; i += 4)
          rgb.push(data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255);
        out.push(rgb);
      }
      return out;
    },
    {
      b64s: pngs.map((b) => b.toString('base64')),
      w: METER_SIZE.w,
      h: METER_SIZE.h,
      crop,
    },
  );
}

/** Mean absolute RGB difference (0..1) of full-size PNG pairs, computed in the browser. */
async function diffFull(page: Page, ...pairs: [Buffer, Buffer][]): Promise<number[]> {
  return page.evaluate(
    async (pairs) => {
      const pixels = async (b64: string) => {
        const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
        const img = await createImageBitmap(blob);
        const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, img.width, img.height).data;
      };
      const out: number[] = [];
      for (const [a, b] of pairs) {
        const [pa, pb] = [await pixels(a), await pixels(b)];
        let sum = 0;
        for (let i = 0; i < pa.length; i += 4)
          sum +=
            Math.abs(pa[i]! - pb[i]!) +
            Math.abs(pa[i + 1]! - pb[i + 1]!) +
            Math.abs(pa[i + 2]! - pb[i + 2]!);
        out.push(sum / ((pa.length / 4) * 3 * 255));
      }
      return out;
    },
    pairs.map(([a, b]) => [a.toString('base64'), b.toString('base64')] as [string, string]),
  );
}

const meanAbsDiff = (a: number[], b: number[]) =>
  a.reduce((s, v, i) => s + Math.abs(v - b[i]!), 0) / a.length;
const luminance = (a: number[]) => {
  let s = 0;
  for (let i = 0; i < a.length; i += 3)
    s += 0.2126 * a[i]! + 0.7152 * a[i + 1]! + 0.0722 * a[i + 2]!;
  return s / (a.length / 3);
};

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

async function open(page: Page, tier: string) {
  await page.goto(`/?tier=${tier}`);
  await page.waitForFunction(() => (window as StoryWindow).__story?.state.ready === true, null, {
    timeout: 180_000,
  });
  await expect(page.locator('.poster')).toHaveAttribute('data-hidden', 'true', {
    timeout: 180_000,
  });
}

test.describe('into the grain', () => {
  test.describe.configure({ mode: 'serial', timeout: 2_400_000 });

  for (const tier of ['high', 'low'] as const) {
    test(`dive on ${tier} tier: contact sheet, jump meter, budgets`, async ({ page }) => {
      const problems = watchConsole(page);
      await open(page, tier);

      const step = FINE_STEP;
      const count = Math.round((END - START) / step) + 1;
      const shots: { p: number; png: Buffer; calls: number; triangles: number; mode: string }[] =
        [];
      for (let i = 0; i < count; i++) {
        const p = Math.round((START + i * step) * 1e4) / 1e4;
        await goTo(page, p);
        const s = await page.evaluate(() => ({
          ...(window as StoryWindow).__debugStats!,
          mode: (window as StoryWindow).__render!.mode,
        }));
        shots.push({ p, png: await page.screenshot(), ...s });
      }

      // Contact sheet: 15 evenly spaced frames.
      const every = (count - 1) / (CONTACT_FRAMES - 1);
      const contact = Array.from(
        { length: CONTACT_FRAMES },
        (_, i) => shots[Math.round(i * every)]!,
      );
      await contactSheet(
        page,
        contact.map((s) => ({ label: `p ${s.p.toFixed(3)} · ${s.mode}`, png: s.png })),
        `e2e/screenshots/grain-contact-${tier}.png`,
      );

      // Jump meter.
      const reduced = await reduce(
        page,
        shots.map((s) => s.png),
      );
      const report = reduced.map((r, i) => ({
        p: shots[i]!.p,
        lum: +luminance(r).toFixed(3),
        step: i ? +meanAbsDiff(r, reduced[i - 1]!).toFixed(3) : 0,
        calls: shots[i]!.calls,
      }));
      console.info(`grain ${tier}:`, JSON.stringify(report));
      for (let i = 0; i < report.length; i++) {
        const r = report[i]!;
        expect(r.lum, `frame ${r.p} is near black`).toBeGreaterThan(LIMITS.minLuminance);
        if (i) {
          expect(Math.abs(r.lum - report[i - 1]!.lum), `flash at ${r.p}`).toBeLessThan(
            LIMITS.maxLuminanceStep,
          );
          expect(r.step, `jump at ${r.p}`).toBeLessThan(LIMITS.maxStep);
        }
        expect(r.calls).toBeLessThan(150);
        expect(shots[i]!.triangles).toBeLessThan(750_000);
      }

      if (tier === 'high') {
        // Grain match: the same wood in both worlds at the hand-over.
        await goTo(page, HANDOVER_MID);
        await setHook(page, { forceWorld: 'forest' });
        const forest = await page.screenshot();
        await setHook(page, { forceWorld: 'workshop' });
        const workshop = await page.screenshot();
        await setHook(page, { forceWorld: null });
        await contactSheet(
          page,
          [
            { label: `forest only, p ${HANDOVER_MID}`, png: forest },
            { label: `workshop only, p ${HANDOVER_MID}`, png: workshop },
          ],
          'e2e/screenshots/grain-match.png',
        );
        const [f, w] = await reduce(page, [forest, workshop], 0.6);
        const mismatch = meanAbsDiff(f!, w!);
        console.info(`grain match: mean abs diff ${mismatch.toFixed(4)}`);
        expect(mismatch).toBeLessThan(LIMITS.maxGrainMismatch);

        // The off-screen path keeps the on-screen look (forest fog and all).
        await goTo(page, EQUIVALENCE_P);
        const direct = await page.screenshot();
        await waitFrames(page, 3);
        const direct2 = await page.screenshot();
        await setHook(page, { forceOffscreen: true });
        const offscreen = await page.screenshot();
        await setHook(page, { forceOffscreen: false });
        // Full-size diffs run in the page: returning whole frames as arrays can crash it.
        const [noise = 0, pathDiff = 1] = await diffFull(
          page,
          [direct, direct2],
          [direct2, offscreen],
        );
        console.info(
          `display target vs screen: ${(pathDiff * 255).toFixed(2)}/255 (frame noise ${(noise * 255).toFixed(2)}/255)`,
        );
        expect(pathDiff).toBeLessThan(
          noise * LIMITS.pathMismatchOverNoise + LIMITS.pathMismatchSlack,
        );
      }

      expect(problems).toEqual([]);
    });
  }
});
