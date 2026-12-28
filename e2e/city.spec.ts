import { expect, test, type Page } from '@playwright/test';
import { branchName, mappedBranches as branches } from '../src/content/branches';
import { directionsUrl } from '../src/scenes/city/project';
import { copy } from '../src/content/copy';

/**
 * Stage 10 acceptance: the city finale.
 * - Screenshots at 0.90 (the ceiling white-out), 0.95 (the climb) and 1.00 (the overview).
 * - Every branch marker is on screen, readable and tappable on a 390 px phone, and the tap card
 *   opens inside the screen; its directions link opens the branch's exact lat/lng.
 * - The contact section: markers step away, the stubbed form validates and answers.
 * - Draw calls and triangles within budget; clean console.
 */
interface CityWindow {
  __story?: {
    state: { ready: boolean; progress: number; snapCamera: boolean };
    lenis: { scrollTo: (y: number, o: { immediate: boolean; force: boolean }) => void };
    setSnap: (on: boolean) => void;
  };
  __debugStats?: { frames: number; calls: number; triangles: number };
  __render?: { mode: string; passes: number };
}

/** The real map streams tiles from the network. */
const MAP_WAIT = { timeout: 60_000 };
/** How far (px) every pin must follow a 180 px drag across the tilted map. */
const DRAG_MIN = 60;

const SHOTS: [number, string][] = [
  [0.9, '0_90'],
  [0.95, '0_95'],
  [1, '1_00'],
];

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
  const start = await page.evaluate(() => (window as CityWindow).__debugStats?.frames ?? 0);
  await page.waitForFunction(
    ([start, n]) => ((window as CityWindow).__debugStats?.frames ?? 0) >= start! + n!,
    [start, n],
    { timeout: 180_000, polling: 200 },
  );
}

async function ready(page: Page, url: string) {
  await page.goto(url);
  await page.waitForFunction(() => (window as CityWindow).__story?.state.ready === true, null, {
    timeout: 180_000,
  });
  await expect(page.locator('.poster')).toHaveAttribute('data-hidden', 'true', {
    timeout: 180_000,
  });
  await page.evaluate(() => (window as CityWindow).__story!.setSnap(false));
}

/** Jump to a progress value with the camera snapped there, and let the frame settle. */
async function jump(page: Page, p: number) {
  await page.evaluate((p) => {
    const w = window as CityWindow;
    const spacer = document.querySelector<HTMLElement>('[data-story-spacer]')!;
    const max = spacer.offsetHeight - window.innerHeight;
    w.__story!.lenis.scrollTo(Math.round(p * max), { immediate: true, force: true });
  }, p);
  await page.waitForFunction(
    (p) => Math.abs((window as CityWindow).__story!.state.progress - p) < 0.002,
    p,
    { timeout: 120_000 },
  );
  await page.evaluate(() => {
    (window as CityWindow).__story!.state.snapCamera = true;
  });
  // The map model loads lazily: wait for the city world, then a few frames.
  await waitFrames(page, 6);
}

async function markerRects(page: Page) {
  return page.$$eval('.city-marker__button', (els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: el.textContent ?? '',
        x0: r.left,
        y0: r.top,
        x1: r.right,
        y1: r.bottom,
        visible: getComputedStyle(el.parentElement!).visibility === 'visible',
      };
    }),
  );
}

test.describe('city finale', () => {
  test.describe.configure({ mode: 'serial', timeout: 900_000 });

  for (const tier of ['high', 'low'] as const) {
    test(`desktop ${tier}: white-out, climb and overview screenshots; markers and budgets`, async ({
      page,
    }) => {
      const problems = watchConsole(page);
      await page.setViewportSize({ width: 1280, height: 800 });
      await ready(page, `/?tier=${tier}`);

      for (const [p, name] of SHOTS) {
        await jump(page, p);
        // From the end of the ceiling white-out the real map covers the canvas, which then
        // draws nothing (the map's tiles stream from OpenFreeMap: allow time to arrive).
        if (p >= 0.903) await expect(page.locator('.real-map')).toHaveCSS('opacity', '1', MAP_WAIT);
        const stats = await page.evaluate(() => {
          const w = window as CityWindow;
          return { mode: w.__render!.mode, ...w.__debugStats! };
        });
        expect(stats.mode).toBe(p < 0.903 ? 'cityHandover' : 'realMap');
        expect(stats.calls).toBeLessThan(150);
        expect(stats.triangles).toBeLessThan(750_000);
        await page.screenshot({ path: `e2e/screenshots/city-${tier}-${name}.png` });
      }

      // At the end every branch is on screen, with a directions link to its exact lat/lng.
      const rects = await markerRects(page);
      expect(rects).toHaveLength(branches.length);
      for (const r of rects) {
        expect(r.visible).toBe(true);
        expect(r.x0).toBeGreaterThanOrEqual(0);
        expect(r.x1).toBeLessThanOrEqual(1280);
        expect(r.y0).toBeGreaterThanOrEqual(0);
        expect(r.y1).toBeLessThanOrEqual(800);
      }
      const hrefs = await page.$$eval('.contact__branches a[target=_blank]', (as) =>
        as.map((a) => (a as HTMLAnchorElement).href),
      );
      expect(hrefs).toEqual(branches.map((b) => directionsUrl(b.coordinates)));

      // The map is the visitor's now: a drag pans it and the markers follow their pins, while a
      // plain wheel still scrolls the page (cooperative gestures).
      await expect(page.locator('.real-map__canvas')).toHaveAttribute('data-interactive', '');
      const before = await markerRects(page);
      await page.mouse.move(700, 500);
      await page.mouse.down();
      await page.mouse.move(520, 420, { steps: 10 });
      await page.mouse.up();
      // A pin near the far edge of the tilted map moves less than the pointer: wait until it
      // has moved at least DRAG_MIN.
      await expect
        .poll(async () => (await markerRects(page))[0]!.x0, MAP_WAIT)
        .toBeLessThan(before[0]!.x0 - DRAG_MIN);
      const after = await markerRects(page);
      // Every pin moves with the map (by different amounts: the map is tilted).
      for (let i = 0; i < after.length; i++) {
        expect(after[i]!.x0 - before[i]!.x0).toBeLessThan(-DRAG_MIN);
        expect(after[i]!.y0 - before[i]!.y0).toBeLessThan(0);
      }
      expect(problems).toEqual([]);
    });
  }

  test('phone (390 px, touch): markers readable and tappable, card on screen, contact form', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const problems = watchConsole(page);
    await ready(page, '/?tier=low');
    await jump(page, 1);
    // The real map takes over the markers once it covers the canvas.
    await expect(page.locator('.real-map')).toHaveCSS('opacity', '1', MAP_WAIT);
    await waitFrames(page, 6);

    const rects = await markerRects(page);
    expect(rects).toHaveLength(branches.length);
    for (const r of rects) {
      expect(r.visible).toBe(true);
      // Inside the screen, at least a 44 px target, and never on top of another marker.
      expect(r.x0).toBeGreaterThanOrEqual(0);
      expect(r.x1).toBeLessThanOrEqual(390);
      // (Half a pixel of slack: sub-pixel transforms measure 43.99997.)
      expect(r.y1 - r.y0).toBeGreaterThanOrEqual(43.5);
      expect(r.x1 - r.x0).toBeGreaterThanOrEqual(43.5);
      for (const o of rects) {
        if (o === r) continue;
        const overlap = r.x0 < o.x1 && o.x0 < r.x1 && r.y0 < o.y1 && o.y0 < r.y1;
        expect(overlap, `${r.label} overlaps ${o.label}`).toBe(false);
      }
    }
    // Labels are real text at a readable size (once a showroom has a known location).
    if (branches.length > 0) {
      const fontSize = await page.$eval('.city-marker__label', (el) =>
        parseFloat(getComputedStyle(el).fontSize),
      );
      expect(fontSize).toBeGreaterThanOrEqual(12);
    }

    // Tap each marker: its card opens, on screen, with the right branch and directions.
    for (const b of branches) {
      const button = page.locator(`[data-city-marker="${b.slug}"] .city-marker__button`);
      await button.tap();
      const card = page.locator('#city-card');
      await expect(card).toBeVisible();
      await expect(card.locator('.city-card__name')).toHaveText(branchName(b));
      await expect(card.getByRole('link', { name: /directions/i })).toHaveAttribute(
        'href',
        directionsUrl(b.coordinates),
      );
      // The demo phone is text, never a tel: link.
      expect(await card.locator('a[href^="tel:"]').count()).toBe(0);
      const box = (await card.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      expect(box.y + box.height).toBeLessThanOrEqual(844);
    }
    await page.screenshot({ path: 'e2e/screenshots/city-phone.png' });
    // A card opens only from a marker: none until a showroom has a known location (FILL).
    if (branches.length > 0) {
      await page.locator('#city-card .city-card__close').tap();
      await expect(page.locator('#city-card')).toBeHidden();
    }

    // Contact: the markers step away as it covers the map; the stub validates and answers.
    await page.locator('#contact').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 200));
    await expect(page.locator('[data-city-markers]')).not.toHaveAttribute('data-visible', '');
    await expect(page.locator('.city-marker__button').first()).toBeHidden();
    const form = page.locator('.contact__form');
    await form.getByRole('button', { name: 'Send' }).tap();
    await expect(page.locator('.contact__status')).toHaveText(/check the fields/i);
    await form.getByLabel('Your name').fill('Test Visitor');
    await form.getByLabel('Email').fill('visitor@example.com');
    await form.getByLabel(/looking for/i).fill('Do you make the dining table in walnut?');
    await form.getByRole('button', { name: 'Send' }).tap();
    await expect(page.locator('.contact__sent')).toHaveText(copy.contact.sent);
    await page.screenshot({ path: 'e2e/screenshots/city-contact-phone.png' });
    expect(problems).toEqual([]);
    await context.close();
  });
});
