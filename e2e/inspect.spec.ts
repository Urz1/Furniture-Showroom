import { expect, test, type Page } from '@playwright/test';
import { copy } from '../src/content/copy';

/**
 * Stage 9 acceptance: inspect mode in the showroom.
 * - Deep link /?piece=slug opens the showroom with that piece lifted and its card open.
 * - Mouse: click a piece to inspect it, click off it to close. Touch: a swipe never selects, a tap
 *   does. Keyboard: Tab to a piece, Enter inspects, Esc closes and focus returns.
 * - The story is paused while inspecting and resumes from the same place.
 * - The card never covers the piece at any width from 360 px to 2560 px.
 * - Screenshots of a selected piece on desktop and on a 390 px phone; clean console.
 */
const WIDTHS: [number, number][] = [
  [360, 740],
  [768, 1024],
  [1440, 900],
  [2560, 1440],
];

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface InspectWindow {
  __story?: {
    state: { ready: boolean; progress: number; snapCamera: boolean };
    lenis: { scrollTo: (y: number, o: { immediate: boolean; force: boolean }) => void };
    stops: readonly number[];
    setSnap: (on: boolean) => void;
  };
  __debugStats?: { frames: number };
  __inspect?: {
    state: { active: boolean; entry: { pick: { slug: string } } | null };
    settle: () => void;
    pieceRect: () => Rect | null;
    screenOf: (slug: string) => { x: number; y: number } | null;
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
  const start = await page.evaluate(() => (window as InspectWindow).__debugStats?.frames ?? 0);
  await page.waitForFunction(
    ([start, n]) => ((window as InspectWindow).__debugStats?.frames ?? 0) >= start! + n!,
    [start, n],
    { timeout: 180_000, polling: 200 },
  );
}

async function ready(page: Page, url: string) {
  await page.goto(url);
  await page.waitForFunction(() => (window as InspectWindow).__story?.state.ready === true, null, {
    timeout: 180_000,
  });
  await expect(page.locator('.poster')).toHaveAttribute('data-hidden', 'true', {
    timeout: 180_000,
  });
  await page.evaluate(() => (window as InspectWindow).__story!.setSnap(false));
}

/** Jump to a room's stop and let it render. */
async function goToRoom(page: Page, room: number) {
  await page.evaluate((room) => {
    const w = window as InspectWindow;
    const p = w.__story!.stops[room]!;
    // The story spans the spacer only (the contact section follows it).
    const max =
      document.querySelector<HTMLElement>('[data-story-spacer]')!.offsetHeight - window.innerHeight;
    w.__story!.lenis.scrollTo(Math.round(p * max), { immediate: true, force: true });
  }, room);
  await page.waitForFunction(
    (room) => {
      const w = window as InspectWindow;
      return Math.abs(w.__story!.state.progress - w.__story!.stops[room]!) < 0.002;
    },
    room,
    { timeout: 120_000, polling: 200 },
  );
  await page.evaluate(() => {
    (window as InspectWindow).__story!.state.snapCamera = true;
  });
  await waitFrames(page, 4);
}

const isActive = (page: Page) =>
  page.evaluate(() => (window as InspectWindow).__inspect?.state.active === true);

/** Skip the lift and camera blend (software frames are slow), then let it render. */
async function settle(page: Page) {
  await page.waitForFunction(
    () => (window as InspectWindow).__inspect?.state.active === true,
    null,
    {
      timeout: 120_000,
      polling: 200,
    },
  );
  await page.evaluate(() => (window as InspectWindow).__inspect!.settle());
  await waitFrames(page, 4);
}

async function overlap(page: Page): Promise<{ piece: Rect; card: Rect; overlaps: boolean }> {
  return page.evaluate(() => {
    const piece = (window as InspectWindow).__inspect!.pieceRect()!;
    const r = document.querySelector('[data-inspect-card]')!.getBoundingClientRect();
    const card = { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom };
    const overlaps =
      piece.x1 > card.x0 && piece.x0 < card.x1 && piece.y1 > card.y0 && piece.y0 < card.y1;
    return { piece, card, overlaps };
  });
}

test.describe('inspect mode', () => {
  test.describe.configure({ mode: 'serial', timeout: 900_000 });

  test('desktop: deep link, card facts, no overlap at any width, mouse, close and resume', async ({
    page,
  }) => {
    const problems = watchConsole(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await ready(page, '/?piece=sheba-three-seat-sofa&tier=low');
    await settle(page);

    const card = page.locator('[data-inspect-card]');
    await expect(card).toBeVisible();
    // Client mode: the 3D pieces are staging props, so the card names only the kind of piece and
    // states no wood, size, price or showroom (those belong to Maika's real pieces).
    await expect(card.getByRole('heading', { level: 2 })).toHaveText('Sofa');
    await expect(card).not.toContainText('ETB');
    await expect(card).not.toContainText('cm');
    await expect(card).not.toContainText('[[FILL');
    await expect(card.getByRole('link', { name: /See it in/ })).toHaveCount(0);
    // The 3D pieces are staging; the card points to Maika's real pieces of that room on /collections.
    await expect(card.getByRole('link', { name: copy.pieces.seeRoom })).toHaveAttribute(
      'href',
      /^\/collections#room-[a-z]+$/,
    );
    expect((await overlap(page)).overlaps).toBe(false);
    await page.screenshot({ path: 'e2e/screenshots/inspect-desktop.png' });

    for (const [width, height] of WIDTHS) {
      await page.setViewportSize({ width, height });
      await waitFrames(page, 3);
      await page.evaluate(() => (window as InspectWindow).__inspect!.settle());
      await waitFrames(page, 3);
      const o = await overlap(page);
      expect(o.overlaps, `${width}x${height} ${JSON.stringify(o)}`).toBe(false);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await waitFrames(page, 3);

    // The story is paused: wheel zooms, it does not scroll.
    const before = await page.evaluate(() => (window as InspectWindow).__story!.state.progress);
    await page.mouse.move(300, 400);
    await page.mouse.wheel(0, -200);
    await waitFrames(page, 2);
    expect(await page.evaluate(() => (window as InspectWindow).__story!.state.progress)).toBe(
      before,
    );

    // Esc closes; the story resumes from the same place and the URL forgets the piece.
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    expect(await isActive(page)).toBe(false);
    expect(page.url()).not.toContain('piece=');
    expect(await page.evaluate(() => (window as InspectWindow).__story!.state.progress)).toBe(
      before,
    );

    // Mouse: click a piece to inspect it, click off it to close.
    await waitFrames(page, 6);
    const info = await page.evaluate(() =>
      (window as unknown as { __inspect: { info: () => unknown } }).__inspect.info(),
    );
    const at = await page.evaluate(() =>
      (window as InspectWindow).__inspect!.screenOf('tej-coffee-table'),
    );
    expect(at, JSON.stringify(info)).not.toBeNull();
    await page.mouse.click(at!.x, at!.y);
    await settle(page);
    expect(
      await page.evaluate(() => (window as InspectWindow).__inspect!.state.entry?.pick.slug),
    ).toBe('tej-coffee-table');
    // Off every piece and off the card: the first point of a grid over the free part that hits
    // nothing.
    const miss = await page.evaluate(() => {
      const w = window as unknown as {
        __inspect: { hitAt: (x: number, y: number) => string | null };
      };
      const r = document.querySelector('[data-inspect-card]')!.getBoundingClientRect();
      for (let y = 120; y < innerHeight - 120; y += 40)
        for (let x = 40; x < r.left - 40; x += 40) if (!w.__inspect.hitAt(x, y)) return { x, y };
      return null;
    });
    expect(miss).not.toBeNull();
    await page.mouse.click(miss!.x, miss!.y);
    await expect(card).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('keyboard only: Tab to a piece, Enter inspects, Esc closes, focus returns', async ({
    page,
  }) => {
    const problems = watchConsole(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await ready(page, '/?tier=low');
    await goToRoom(page, 3);
    const panel = page.locator('[data-room-panel][data-current]');
    await panel.locator('a').focus();
    await page.keyboard.press('Tab');
    const first = panel.locator('.room-panel__piece').first();
    await expect(first).toBeFocused();
    await expect(first).toBeVisible();
    await page.keyboard.press('Enter');
    await settle(page);
    await expect(page.locator('[data-inspect-card]')).toBeVisible();
    await expect(page.locator('#inspect-card-title')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-inspect-card]')).toHaveCount(0);
    await expect(first).toBeFocused();
    expect(problems).toEqual([]);
  });

  test('phone (390 px, touch): a swipe never selects, a tap does; bottom sheet clear of the piece', async ({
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
    await goToRoom(page, 2);
    await page.evaluate(() => {
      (window as InspectWindow).__story!.state.snapCamera = true;
    });
    await waitFrames(page, 4);
    const at = (await page.evaluate(() =>
      (window as InspectWindow).__inspect!.screenOf('wof-queen-bed'),
    ))!;

    // A swipe starting on the bed: no selection.
    const cdp = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
      });
    await touch('touchStart', at.x, at.y);
    for (let i = 1; i <= 6; i++) await touch('touchMove', at.x, at.y - i * 30);
    await touch('touchEnd', at.x, at.y - 180);
    await waitFrames(page, 3);
    expect(await isActive(page)).toBe(false);

    // The swipe may have scrolled: back to the room, then a tap selects.
    await goToRoom(page, 2);
    const at2 = (await page.evaluate(() =>
      (window as InspectWindow).__inspect!.screenOf('wof-queen-bed'),
    ))!;
    await page.touchscreen.tap(at2.x, at2.y);
    await settle(page);
    expect(
      await page.evaluate(() => (window as InspectWindow).__inspect!.state.entry?.pick.slug),
    ).toBe('wof-queen-bed');
    await expect(page.locator('[data-inspect-card]')).toBeVisible();
    expect((await overlap(page)).overlaps).toBe(false);
    await page.screenshot({ path: 'e2e/screenshots/inspect-phone.png' });
    await page.locator('.inspect-card__close').tap();
    await expect(page.locator('[data-inspect-card]')).toHaveCount(0);
    expect(problems).toEqual([]);
    await context.close();
  });
});
