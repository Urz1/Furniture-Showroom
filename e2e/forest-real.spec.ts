import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/**
 * The real forest and dive (src/scenes/forest/plates): 15 evenly spaced frames from the first
 * forest frame to the end of the hand-over, as a contact sheet, and a side-by-side with the
 * procedural frames the realism audit judged (docs/realism-audit.md; kept in
 * e2e/screenshots/audit/). Plus: every frame comes from loaded real images (the walk frame shown is
 * the one wanted, all photos loaded), no black frame or flash, budgets, a clean console.
 */
const START = 0;
const END = 0.25;
const FRAMES = 15;
/** The audit's forest checkpoints (e2e/screenshots/audit/forest-high-p*.png). */
const AUDIT_FOREST = [0, 0.06, 0.12, 0.17];
const AUDIT_DIR = 'e2e/screenshots/audit';
const PHOTOS = 4;
const LIMITS = { minLuminance: 0.04, maxLuminanceStep: 0.12 };

interface StoryWindow {
  __story?: {
    state: { ready: boolean; progress: number; snapCamera: boolean };
    lenis: { scrollTo: (y: number, o: { immediate: boolean; force: boolean }) => void };
  };
  __debugStats?: { calls: number; triangles: number; frames: number };
  __render?: { mode: string };
  __forestPlate?: {
    walkTarget: number;
    walkShown: number;
    photos: number;
    mistReady: number;
    still: boolean;
  };
}

async function waitFrames(page: Page, n: number) {
  const start = await page.evaluate(() => (window as StoryWindow).__debugStats?.frames ?? 0);
  await page.waitForFunction(
    ([s, k]) => ((window as StoryWindow).__debugStats?.frames ?? 0) >= s! + k!,
    [start, n],
    { timeout: 180_000, polling: 200 },
  );
}

async function goTo(page: Page, p: number) {
  await page.evaluate((p) => {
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
  // The wanted walk frame is decoded and on screen (or the still / the dive has taken over).
  await page.waitForFunction(
    () => {
      const f = (window as StoryWindow).__forestPlate;
      return !!f && (f.still || f.walkShown === f.walkTarget);
    },
    null,
    { timeout: 180_000, polling: 250 },
  );
  await waitFrames(page, 4);
}

async function luminances(page: Page, pngs: Buffer[]): Promise<number[]> {
  return page.evaluate(
    async (b64s) => {
      const out: number[] = [];
      for (const b64 of b64s) {
        const img = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${b64}`)).blob(),
        );
        const ctx = new OffscreenCanvas(64, 40).getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0, 64, 40);
        const d = ctx.getImageData(0, 0, 64, 40).data;
        let s = 0;
        for (let i = 0; i < d.length; i += 4)
          s += (0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!) / 255;
        out.push(s / (d.length / 4));
      }
      return out;
    },
    pngs.map((b) => b.toString('base64')),
  );
}

async function sheet(
  page: Page,
  cells: { label: string; png: Buffer }[],
  path: string,
  columns: number,
) {
  const s = await page.context().newPage();
  await s.setViewportSize({ width: 1800, height: 900 });
  const html = cells
    .map(
      (c) =>
        `<figure><img src="data:image/png;base64,${c.png.toString('base64')}"><figcaption>${c.label}</figcaption></figure>`,
    )
    .join('');
  await s.setContent(
    `<style>body{margin:0;background:#151515;font:12px sans-serif;color:#ccc;display:grid;grid-template-columns:repeat(${columns},1fr);gap:6px;padding:6px}figure{margin:0}img{width:100%;display:block}figcaption{padding:2px 0}</style>${html}`,
  );
  await s.waitForFunction(() => [...document.images].every((i) => i.complete));
  await s.screenshot({ path, fullPage: true });
  await s.close();
}

test('real forest and dive: contact sheet next to the audit frames', async ({ page }) => {
  test.setTimeout(3_600_000);
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));

  // The audit frames are kept before forest.spec overwrites its own screenshots.
  for (const p of AUDIT_FOREST) {
    const name = `forest-high-p${String(p).replace('.', '_')}.png`;
    if (!existsSync(`${AUDIT_DIR}/${name}`) && existsSync(`e2e/screenshots/${name}`))
      copyFileSync(`e2e/screenshots/${name}`, `${AUDIT_DIR}/${name}`);
  }

  await page.goto('/?tier=high');
  await page.waitForFunction(() => (window as StoryWindow).__story?.state.ready === true, null, {
    timeout: 300_000,
  });
  // Photos load once the walk is under way (PLATES.loadPhotosAt): pass that point, wait for them.
  await goTo(page, 0.05);
  await page.waitForFunction(
    (n) => ((window as StoryWindow).__forestPlate?.photos ?? 0) >= n,
    PHOTOS,
    { timeout: 300_000, polling: 500 },
  );

  const shots: { p: number; png: Buffer; mode: string }[] = [];
  for (let i = 0; i < FRAMES; i++) {
    const p = Math.round((START + ((END - START) * i) / (FRAMES - 1)) * 1e4) / 1e4;
    await goTo(page, p);
    const stats = await page.evaluate(() => ({
      calls: (window as StoryWindow).__debugStats!.calls,
      triangles: (window as StoryWindow).__debugStats!.triangles,
      mode: (window as StoryWindow).__render?.mode ?? '',
    }));
    expect(stats.calls, `draw calls at ${p}`).toBeLessThan(150);
    expect(stats.triangles, `triangles at ${p}`).toBeLessThan(750_000);
    shots.push({ p, png: await page.screenshot(), mode: stats.mode });
  }
  await sheet(
    page,
    shots.map((s) => ({ label: `p ${s.p.toFixed(3)} · ${s.mode}`, png: s.png })),
    'e2e/screenshots/forest-real-contact-high.png',
    5,
  );

  const lum = await luminances(
    page,
    shots.map((s) => s.png),
  );
  console.info(`forest real: ${JSON.stringify(shots.map((s, i) => [s.p, +lum[i]!.toFixed(3)]))}`);
  lum.forEach((l, i) => {
    expect(l, `frame ${shots[i]!.p} is near black`).toBeGreaterThan(LIMITS.minLuminance);
    if (i)
      expect(Math.abs(l - lum[i - 1]!), `flash at ${shots[i]!.p}`).toBeLessThan(
        LIMITS.maxLuminanceStep,
      );
  });

  // Side by side with the audit: the same checkpoints, procedural (before) and real (now), then
  // the audit's dive contact sheet beside this one.
  const pairs: { label: string; png: Buffer }[] = [];
  for (const p of AUDIT_FOREST) {
    const name = `forest-high-p${String(p).replace('.', '_')}.png`;
    await goTo(page, p);
    pairs.push({ label: `audit (procedural), p ${p}`, png: readFileSync(`${AUDIT_DIR}/${name}`) });
    pairs.push({ label: `now (real), p ${p}`, png: await page.screenshot() });
  }
  pairs.push({
    label: 'audit dive 0.16-0.30 (procedural)',
    png: readFileSync(`${AUDIT_DIR}/grain-contact-high.png`),
  });
  pairs.push({
    label: 'now: forest and dive 0.00-0.25 (real)',
    png: readFileSync('e2e/screenshots/forest-real-contact-high.png'),
  });
  await sheet(page, pairs, 'e2e/screenshots/forest-real-vs-audit.png', 2);

  expect(problems).toEqual([]);
});

test('reduced motion: the walk is a few crossfading real stills, not a scrubbed clip', async ({
  page,
}) => {
  test.setTimeout(900_000);
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?tier=low');
  await page.waitForFunction(() => (window as StoryWindow).__story?.state.ready === true, null, {
    timeout: 300_000,
  });
  const shots: Buffer[] = [];
  for (const p of [0.03, 0.09]) {
    await page.evaluate((p) => {
      const max =
        document.querySelector<HTMLElement>('[data-story-spacer]')!.offsetHeight -
        window.innerHeight;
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
    // -1: the walk is not scrubbed frame by frame (stills crossfade instead).
    await page.waitForFunction(
      () => (window as StoryWindow).__forestPlate?.walkTarget === -1,
      null,
      { timeout: 120_000, polling: 250 },
    );
    await waitFrames(page, 6);
    shots.push(await page.screenshot());
  }
  const lum = await luminances(page, shots);
  for (const l of lum) expect(l).toBeGreaterThan(LIMITS.minLuminance);
  expect(problems).toEqual([]);
});
