import { expect, test, type Page } from '@playwright/test';

/**
 * /lab/realism acceptance: a filmed sequence, a splat and a scanned mesh side by side under one
 * grade. Screenshots at three scroll positions (and one without the grade, for comparison), plus
 * per-panel tone stats so "looks like one camera" has numbers next to the pictures.
 */
interface RealismLabWindow {
  __realismLab?: {
    progress: number;
    splatCount: number;
    meshReady: boolean;
    plateFrame: number;
    frames: number;
    stats: () => { calls: number; triangles: number; passes: number; blur: number[] };
  };
}

const BUDGET = { calls: 150, triangles: 750_000 };

async function waitFrames(page: Page, n: number) {
  const start = await page.evaluate(
    () => (window as unknown as RealismLabWindow).__realismLab?.frames ?? 0,
  );
  await page.waitForFunction(
    ([s, k]) => ((window as unknown as RealismLabWindow).__realismLab?.frames ?? 0) >= s + k,
    [start, n] as const,
    { timeout: 300_000 },
  );
}

async function scrollTo(page: Page, p: number) {
  await page.evaluate((v) => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.round(v * max));
  }, p);
  await waitFrames(page, 12);
}

/** Mean luminance, its spread and the black / white points of each third of a screenshot. */
async function panelStats(page: Page, png: Buffer) {
  return page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d', {
      willReadFrequently: true,
    })!;
    ctx.drawImage(img, 0, 0);
    const out = [];
    for (let k = 0; k < 3; k++) {
      // Middle band of each panel: below the labels, above the toolbar.
      const x0 = Math.round((k * img.width) / 3 + img.width * 0.03);
      const w = Math.round(img.width / 3 - img.width * 0.06);
      const y0 = Math.round(img.height * 0.2);
      const h = Math.round(img.height * 0.6);
      const d = ctx.getImageData(x0, y0, w, h).data;
      const lum: number[] = [];
      for (let i = 0; i < d.length; i += 16)
        lum.push((0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!) / 255);
      lum.sort((a, b) => a - b);
      const mean = lum.reduce((s, v) => s + v, 0) / lum.length;
      out.push({
        mean,
        p02: lum[Math.floor(lum.length * 0.02)]!,
        p98: lum[Math.floor(lum.length * 0.98)]!,
      });
    }
    return out;
  }, png.toString('base64'));
}

test('realism lab: sequence, splat and scanned mesh under one grade', async ({ page }) => {
  test.setTimeout(1_200_000);
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
  });
  await page.goto('/lab/realism?tier=high');
  await page.waitForFunction(
    () => {
      const l = (window as unknown as RealismLabWindow).__realismLab;
      return !!l && l.meshReady && l.splatCount > 0 && l.plateFrame >= 0;
    },
    null,
    { timeout: 600_000 },
  );

  const report: Record<string, unknown> = {};
  for (const p of [0, 0.5, 1]) {
    await scrollTo(page, p);
    const png = await page.screenshot({
      path: `e2e/screenshots/lab-realism-${p}.png`,
      timeout: 600_000,
    });
    const stats = await page.evaluate(() =>
      (window as unknown as RealismLabWindow).__realismLab!.stats(),
    );
    report[`p${p}`] = { panels: await panelStats(page, png), ...stats };
    expect(stats.calls, `draw calls at ${p}`).toBeLessThan(BUDGET.calls);
    expect(stats.triangles, `triangles at ${p}`).toBeLessThan(BUDGET.triangles);
    expect(stats.passes, 'views + DoF + motion blur + grade').toBe(4);
  }
  console.info(`realism lab: ${JSON.stringify(report)}`);

  // The same frame without the shared grade, for comparison.
  await page.goto('/lab/realism?tier=high&grade=0');
  await page.waitForFunction(
    () => {
      const l = (window as unknown as RealismLabWindow).__realismLab;
      return !!l && l.meshReady && l.splatCount > 0 && l.plateFrame >= 0;
    },
    null,
    { timeout: 600_000 },
  );
  await scrollTo(page, 0.5);
  await page.screenshot({ path: 'e2e/screenshots/lab-realism-ungraded-0.5.png', timeout: 600_000 });

  expect(problems).toEqual([]);
});
