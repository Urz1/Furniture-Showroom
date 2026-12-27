import { expect, test, type Page } from '@playwright/test';
import { copy } from '../src/content/copy';
import { shown } from '../src/content/fill';
import { products } from '../src/content/products';

/**
 * The /pieces page: the room chips, the piece overlay and full page, "Ask about this piece", and
 * client-mode hygiene (no raw [[FILL]] on screen, noindex, clean console). Screenshots of each
 * part at phone (390) and desktop (1440) width go to e2e/screenshots/pieces-<width>-<part>.png.
 */

/** Rooms in page order, as the brief sets them (workshop has no room of its own). */
const ROOM_ORDER = ['living', 'dining', 'kitchens', 'office', 'closets', 'details'] as const;
/** Time for a smooth chip jump to land and the observer to mark the chip (ms). */
const SETTLE_MS = 1200;
/** Widths to photograph: phone first (with a retina pixel ratio), then desktop. */
const VIEWPORTS = [
  { name: '390', width: 390, height: 844, deviceScaleFactor: 2 },
  { name: '1440', width: 1440, height: 900, deviceScaleFactor: 1 },
];

/** The name a piece shows on screen (a FILL name falls back to its label, e.g. "Kitchen 1"). */
function nameOf(slug: string): string {
  const name = shown(products.find((p) => p.slug === slug)!.name);
  if (!name) throw new Error(`${slug} has no name to show`);
  return name;
}
const multiPhoto = products.find((p) => p.images.length >= 3)!;

/** Collects console errors and warnings, and uncaught page errors. */
function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  return problems;
}

/** Waits for fonts and for every image now on screen to finish decoding. */
async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const onScreen = [...document.images].filter((img) => {
      const r = img.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
    });
    await Promise.all(onScreen.map((img) => img.decode().catch(() => undefined)));
  });
  await page.waitForTimeout(300);
}

async function chip(page: Page, id: string) {
  await page.click(`.room-chips a[href="#${id}"]`);
  await page.waitForTimeout(SETTLE_MS);
}

async function openPiece(page: Page, slug: string) {
  await page.locator(`a[href="/pieces/${slug}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/pieces/${slug}$`));
  await expect(page.locator('dialog[open] h2')).toHaveText(nameOf(slug));
}

async function expectClosed(page: Page) {
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page).toHaveURL(/\/pieces(#[\w-]+)?$/);
}

test.describe('/pieces', () => {
  test('rooms, cards and client-mode hygiene', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto('/pieces');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const body = await page.locator('body').innerText();
    expect(body).not.toContain('[[FILL');
    expect(await page.content()).not.toMatch(/tidwood/i);

    // Rooms in the brief's order, each holding exactly its category's pieces.
    const ids = await page.locator('.piece-room').evaluateAll((els) => els.map((e) => e.id));
    expect(ids).toEqual(ROOM_ORDER.map((c) => `room-${c}`));
    for (const c of ROOM_ORDER) {
      const slugs = products.filter((p) => p.category === c).map((p) => `/pieces/${p.slug}`);
      const hrefs = await page
        .locator(`#room-${c} .piece-card a`)
        .evaluateAll((els) => els.map((e) => e.getAttribute('href')));
      expect(hrefs.sort()).toEqual(slugs.sort());
    }
    // Every card says what it opens; every photo has alt text.
    for (const p of products.slice(0, 5)) {
      await expect(page.locator(`a[href="/pieces/${p.slug}"]`)).toHaveAttribute(
        'aria-label',
        copy.pieces.open.replace('{name}', nameOf(p.slug)),
      );
    }
    expect(await page.locator('main img:not([alt])').count()).toBe(0);
    // Only the hero loads eagerly; the collage waits for the reader.
    expect(await page.locator('.piece-card img[loading="lazy"]').count()).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });

  test('chips: jump to rooms, mark the current one, keep history clean', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto('/pieces');
    await expect(page.locator('.room-chips a[aria-current="true"]')).toHaveText(copy.pieces.all);

    const historyBefore = await page.evaluate(() => history.length);
    for (const c of ROOM_ORDER) {
      await chip(page, `room-${c}`);
      await expect(page.locator(`.room-chips a[href="#room-${c}"]`)).toHaveAttribute(
        'aria-current',
        'true',
      );
      await expect(page.locator('.room-chips a[aria-current="true"]')).toHaveCount(1);
      await expect(page.locator(`#room-${c} h2`)).toBeInViewport();
      await expect(page).toHaveURL(new RegExp(`#room-${c}$`));
    }
    // Chips replace the hash, so Back from a piece still belongs to the router.
    expect(await page.evaluate(() => history.length)).toBe(historyBefore);

    // The chips stick to the top while the rooms scroll under them.
    expect(await page.locator('.room-chips').evaluate((el) => el.getBoundingClientRect().top)).toBe(
      0,
    );
    expect(problems).toEqual([]);
  });

  test('chips scroll sideways on a phone, keeping the current one in view', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/pieces');
    const strip = page.locator('.room-chips ul');
    expect(await strip.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await chip(page, 'room-details');
    await expect(page.locator('.room-chips a[href="#room-details"]')).toBeInViewport();
  });

  test('detail overlay: gallery, every way to close, and after a chip jump', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto('/pieces');

    await openPiece(page, multiPhoto.slug);
    const total = multiPhoto.images.length;
    const live = page.locator('dialog[open] .gallery [aria-live]');
    await expect(live).toHaveText(
      copy.pieces.photoOf.replace('{n}', '1').replace('{total}', String(total)),
    );
    await page.locator('dialog[open]').getByRole('button', { name: copy.pieces.nextPhoto }).click();
    await expect(live).toHaveText(
      copy.pieces.photoOf.replace('{n}', '2').replace('{total}', String(total)),
    );
    await page.locator('.detail-dialog__close').click();
    await expectClosed(page);

    // Esc, and a tap on the backdrop.
    await openPiece(page, 'armchair-1');
    await page.keyboard.press('Escape');
    await expectClosed(page);
    await openPiece(page, 'armchair-1');
    await page.mouse.click(5, page.viewportSize()!.height - 5);
    await expectClosed(page);

    // Regression: a chip jump before opening must not trap the overlay open.
    await chip(page, 'room-office');
    const card = page.locator('a[href="/pieces/office-2"]');
    await card.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await openPiece(page, 'office-2');
    await page.locator('.detail-dialog__close').click();
    await expectClosed(page);
    // The page underneath stays where the reader left it.
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - scrollBefore)).toBeLessThan(2);
    await expect(card).toBeInViewport();
    expect(problems).toEqual([]);
  });

  test('full piece page and "Ask about this piece"', async ({ page }) => {
    const problems = watchConsole(page);
    const slug = 'kitchen-1';
    await page.goto(`/pieces/${slug}`);
    await expect(page.locator('h1')).toHaveText(nameOf(slug));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    expect(await page.locator('body').innerText()).not.toContain('[[FILL');

    await page.goto('/pieces');
    await openPiece(page, slug);
    await page.locator('dialog[open]').getByRole('link', { name: copy.inspect.ask }).click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`\\?ask=${slug}#contact$`));
    const name = nameOf(slug);
    await expect(page.locator('.contact__about')).toContainText(
      copy.contact.about.replace('{name}', name),
    );
    await expect(page.locator('input[name="piece"]')).toHaveValue(slug);
    await expect(page.locator('textarea[name="message"]')).toHaveValue(
      copy.contact.askMessage.replace('{name}', name),
    );
    expect(problems).toEqual([]);
  });

  test('the story header links to /pieces', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(`header a[href="/pieces"]`)).toHaveText(copy.nav.pieces);
  });

  for (const vp of VIEWPORTS) {
    test(`screenshots at ${vp.name}`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.deviceScaleFactor,
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      const shot = (part: string) =>
        page.screenshot({ path: `e2e/screenshots/pieces-${vp.name}-${part}.png` });

      await page.goto('/pieces');
      await settle(page);
      await shot('hero');
      for (const c of ['living', 'kitchens', 'details'] as const) {
        await chip(page, `room-${c}`);
        await settle(page);
        await shot(`room-${c}`);
      }
      await openPiece(page, multiPhoto.slug);
      await settle(page);
      await shot('detail');
      await page.keyboard.press('Escape');
      await expectClosed(page);
      await page.locator('.process-strip').scrollIntoViewIfNeeded();
      await settle(page);
      await shot('process');
      await page.goto(`/pieces?ask=${multiPhoto.slug}#contact`);
      await page.locator('#contact').scrollIntoViewIfNeeded();
      await settle(page);
      await shot('contact');
      await context.close();
    });
  }
});
