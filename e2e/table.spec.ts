import { expect, test, type Page } from '@playwright/test';

/**
 * Stage 7 acceptance: the grain-to-table transition (0.55-0.63).
 * - A 15-frame contact sheet across 0.55-0.63 (high and low) with no jump and no empty frame.
 * - The match cut: on the macro frame the workshop and the showroom show the same grain (same
 *   object; only the light differs, so the pattern is compared, not the colour).
 * - The reveal ends on the composed room frame, saved as the poster frame
 *   (public/posters/table-reveal.jpg).
 * - Budgets and a clean console on both tiers.
 */
const START = 0.55;
const END = 0.63;
const FRAMES = 15;
/** Inside the table hand-over, while the camera is still on the macro (TABLE_HANDOVER.high). */
const MATCH_P = 0.558;
/** The composed end frame of the reveal (the 0.625 keyframe). */
const POSTER_P = 0.625;
const METER_SIZE = { w: 64, h: 40 };
/** Sample size for the match-cut grain correlation: fine enough to resolve individual grain lines. */
const GRAIN_SIZE = { w: 192, h: 120 };
/** Box-blur radius (px at GRAIN_SIZE) removed before correlating: each world's own light falloff
 *  goes, the grain lines stay. */
const GRAIN_HIGH_PASS = 8;
const BUDGET = { calls: 150, triangles: 750_000 };

const LIMITS = {
  minLuminance: 0.04,
  /** Neighbouring frames are ~0.0057 of scroll apart here (vs 0.005 in the grain meter). */
  maxLuminanceStep: 0.09,
  maxStep: 0.18,
  /** Grain pattern correlation between the two worlds on the macro frame (centre crop, high-passed,
   *  so the different room light does not count). Measured 0.99 with and without the wood scans. */
  minGrainCorrelation: 0.9,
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
async function reduce(
  page: Page,
  pngs: Buffer[],
  crop = 1,
  size = METER_SIZE,
): Promise<number[][]> {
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
      w: size.w,
      h: size.h,
      crop,
    },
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

/** Luminance minus its local mean (box blur of radius r, edges clamped): the fine pattern only. */
function highPass(rgb: number[], w: number, h: number, r: number): number[] {
  const lum: number[] = [];
  for (let i = 0; i < rgb.length; i += 3)
    lum.push(0.2126 * rgb[i]! + 0.7152 * rgb[i + 1]! + 0.0722 * rgb[i + 2]!);
  const at = (x: number, y: number) =>
    lum[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))]!;
  const out: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) sum += at(x + dx, y + dy);
      out.push(at(x, y) - sum / (2 * r + 1) ** 2);
    }
  }
  return out;
}

/** Pearson correlation of two images' grain: high-passed luminance (light falloff, mean and
 *  contrast removed). */
function correlation(a: number[], b: number[]): number {
  const { w, h } = GRAIN_SIZE;
  const la = highPass(a, w, h, GRAIN_HIGH_PASS);
  const lb = highPass(b, w, h, GRAIN_HIGH_PASS);
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const ma = mean(la);
  const mb = mean(lb);
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < la.length; i++) {
    sab += (la[i]! - ma) * (lb[i]! - mb);
    saa += (la[i]! - ma) ** 2;
    sbb += (lb[i]! - mb) ** 2;
  }
  return sab / Math.sqrt(saa * sbb);
}

test.describe('grain to table', () => {
  test.describe.configure({ mode: 'serial', timeout: 2_400_000 });

  for (const tier of ['high', 'low'] as const) {
    test(`reveal on ${tier} tier: contact sheet, match cut, poster, budgets`, async ({ page }) => {
      const problems = watchConsole(page);
      await open(page, tier);
      // Arrive from the assembly so the oil mask and the table are in their real state.
      await goTo(page, 0.5);
      await goTo(page, 0.545);

      const shots: { p: number; png: Buffer; calls: number; triangles: number; mode: string }[] =
        [];
      for (let i = 0; i < FRAMES; i++) {
        const p = Math.round((START + ((END - START) * i) / (FRAMES - 1)) * 1e4) / 1e4;
        await goTo(page, p);
        const s = await page.evaluate(() => ({
          ...(window as StoryWindow).__debugStats!,
          mode: (window as StoryWindow).__render!.mode,
        }));
        shots.push({ p, png: await page.screenshot(), ...s });
      }
      await contactSheet(
        page,
        shots.map((s) => ({ label: `${s.p} ${s.mode}`, png: s.png })),
        `e2e/screenshots/table-contact-${tier}.png`,
      );

      const reduced = await reduce(
        page,
        shots.map((s) => s.png),
      );
      const report = shots.map((s, i) => ({
        p: s.p,
        lum: +luminance(reduced[i]!).toFixed(3),
        step: i ? +meanAbsDiff(reduced[i]!, reduced[i - 1]!).toFixed(3) : 0,
        calls: s.calls,
        mode: s.mode,
      }));
      console.info(`table ${tier}:`, JSON.stringify(report));
      report.forEach((r, i) => {
        expect(r.lum, `frame ${r.p} is near black`).toBeGreaterThan(LIMITS.minLuminance);
        if (i) {
          expect(Math.abs(r.lum - report[i - 1]!.lum), `flash at ${r.p}`).toBeLessThan(
            LIMITS.maxLuminanceStep,
          );
          expect(r.step, `jump at ${r.p}`).toBeLessThan(LIMITS.maxStep);
        }
      });
      for (const s of shots) {
        expect(s.calls, `draw calls at ${s.p}`).toBeLessThan(BUDGET.calls);
        expect(s.triangles, `triangles at ${s.p}`).toBeLessThan(BUDGET.triangles);
      }

      // Match cut: the same grain in both worlds on the macro frame.
      await goTo(page, MATCH_P);
      await setHook(page, { forceWorld: 'workshop' });
      const inWorkshop = await page.screenshot();
      await setHook(page, { forceWorld: 'showroom' });
      const inShowroom = await page.screenshot();
      await setHook(page, { forceWorld: null });
      const [a, b] = await reduce(page, [inWorkshop, inShowroom], 0.5, GRAIN_SIZE);
      const corr = correlation(a!, b!);
      console.info(`table ${tier}: grain correlation workshop vs showroom ${corr.toFixed(3)}`);
      // Saved before the check, so a failing match cut leaves its evidence behind.
      await contactSheet(
        page,
        [
          { label: 'macro, workshop light', png: inWorkshop },
          { label: 'macro, showroom light', png: inShowroom },
        ],
        `e2e/screenshots/table-match-${tier}.png`,
      );
      expect(corr).toBeGreaterThan(LIMITS.minGrainCorrelation);

      // The composed end frame; the high tier's is the poster.
      await goTo(page, POSTER_P);
      await page.screenshot({ path: `e2e/screenshots/table-reveal-${tier}.png` });
      if (tier === 'high')
        await page.screenshot({
          path: 'public/posters/table-reveal.jpg',
          type: 'jpeg',
          quality: 86,
        });

      expect(problems).toEqual([]);
    });
  }
});
