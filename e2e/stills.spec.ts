import { expect, test, type Page } from '@playwright/test';

/**
 * Captures stills of our own story for the pieces page's "How we make it" strip
 * (assets-src/stills/*.png, built by npm run assets:pieces), and re-captures the table-reveal
 * poster (public/posters/table-reveal.jpg) with the current brand in the header.
 * Writes source files, so it only runs on request:
 *   STILLS=1 npx playwright test e2e/stills.spec.ts
 */

type StoryWindow = Window & {
  __story?: {
    state: { ready: boolean; progress: number; snapCamera: boolean };
    lenis: { scrollTo: (y: number, o: { immediate: boolean; force: boolean }) => void };
    setSnap: (on: boolean) => void;
  };
  __debugStats?: { frames: number };
};

/** [file, story progress]: the tree, the saw in the plank, the finished table. */
const STILLS: [string, number][] = [
  ['forest', 0.05],
  ['workshop', 0.335],
  ['table', 0.625],
];
/** Progress of the table-reveal poster (matches POSTER_P in table.spec.ts). */
const POSTER_P = 0.625;
/** Overlay UI hidden in the stills (they show the scene only). */
const HIDE_UI = `.story-header, .progress, .story-lines, .story-line, .demo-label, .rooms,
  .orbit-hint, .city-markers { visibility: hidden !important; opacity: 0 !important; }`;
/** The dev server's badge, hidden in every capture. */
const HIDE_DEV = 'nextjs-portal { display: none !important; }';

async function frames(page: Page, n: number) {
  const start = await page.evaluate(() => (window as StoryWindow).__debugStats?.frames ?? 0);
  await page.waitForFunction(
    ([s, n]) => ((window as StoryWindow).__debugStats?.frames ?? 0) >= s! + n!,
    [start, n],
    { timeout: 240_000, polling: 200 },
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
  await page.evaluate(() => ((window as StoryWindow).__story!.state.snapCamera = true));
  await frames(page, 8);
}

test('capture story stills and the table poster', async ({ page }) => {
  test.skip(!process.env.STILLS, 'writes source files: run with STILLS=1');
  test.setTimeout(900_000);
  await page.goto('/?tier=high');
  await page.waitForFunction(() => (window as StoryWindow).__story?.state.ready === true, null, {
    timeout: 240_000,
  });
  await expect(page.locator('.poster')).toHaveAttribute('data-hidden', 'true', {
    timeout: 240_000,
  });
  await page.evaluate(() => (window as StoryWindow).__story!.setSnap(false));

  await page.addStyleTag({ content: HIDE_DEV });
  const style = await page.addStyleTag({ content: HIDE_UI });
  for (const [name, p] of STILLS) {
    await goTo(page, p);
    await page.screenshot({ path: `assets-src/stills/${name}.png` });
  }
  // The poster last: the table room is loaded by now (the table still just rendered it).
  await style.evaluate((el) => (el as Element).remove());
  await goTo(page, POSTER_P);
  await page.screenshot({ path: 'public/posters/table-reveal.jpg', type: 'jpeg', quality: 86 });
});
