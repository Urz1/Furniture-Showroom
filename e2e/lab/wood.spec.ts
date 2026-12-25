import { expect, test, type Page } from '@playwright/test';

type Params = Record<string, number | string>;
interface LabWindow {
  __lab?: { setParams: (p: Params) => void; setCamera: (c: string) => void; frames: number };
}

async function waitFrames(page: Page, n: number) {
  const start = await page.evaluate(() => (window as unknown as LabWindow).__lab?.frames ?? 0);
  await page.waitForFunction(
    ([s, k]) => ((window as unknown as LabWindow).__lab?.frames ?? 0) >= s + k,
    [start, n] as const,
    { timeout: 120_000 },
  );
}

async function shot(page: Page, name: string, camera: string, params: Params) {
  await page.evaluate(
    ([c, p]) => {
      const lab = (window as unknown as LabWindow).__lab!;
      lab.setCamera(c);
      lab.setParams(p);
    },
    [camera, params] as const,
  );
  await waitFrames(page, 6);
  await page.screenshot({ path: `e2e/screenshots/lab-wood-${name}.png` });
}

test('wood lab screenshots: slice, oil, distances; shader compiles cleanly', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
  });
  await page.goto('/lab/wood?shot&tier=high');
  await page.waitForFunction(
    () => ((window as unknown as LabWindow).__lab?.frames ?? 0) > 3,
    null,
    {
      timeout: 120_000,
    },
  );

  const dry = { oiled: 0, macroDetail: 0 };
  await shot(page, 'slice-0', 'hero', { ...dry, sliceRotation: 0 });
  await shot(page, 'slice-0_5', 'hero', { ...dry, sliceRotation: 0.5 });
  await shot(page, 'slice-1', 'hero', { ...dry, sliceRotation: 1 });
  await shot(page, 'oiled-0', 'cm30', { sliceRotation: 1, oiled: 0, macroDetail: 0.3 });
  await shot(page, 'oiled-1', 'cm30', { sliceRotation: 1, oiled: 1, macroDetail: 0.3 });
  await shot(page, 'dist-far', 'far', { sliceRotation: 1, oiled: 0.6, macroDetail: 0 });
  await shot(page, 'dist-30cm', 'cm30', { sliceRotation: 1, oiled: 0.6, macroDetail: 0.3 });
  await shot(page, 'dist-2cm', 'cm2', { sliceRotation: 1, oiled: 0.6, macroDetail: 1 });

  expect(problems).toEqual([]);
});
