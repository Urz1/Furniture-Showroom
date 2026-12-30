import { expect, test, type Page } from '@playwright/test';
import { collections, materials } from '../src/content/collections';
import { branches } from '../src/content/branches';
import { copy } from '../src/content/copy';

/**
 * The /collections portfolio: the collections index and chips, each chapter's grid and "Ask about…",
 * the illustrative-photo note, the photo viewer, the shortlist (save, send, share),
 * the form's visit and project tabs, and client-mode hygiene (no raw [[FILL]] on screen,
 * noindex, clean console). Screenshots at phone (390) and desktop (1440) width go to
 * e2e/screenshots/pieces-<width>-<part>.png.
 */

/** Chapters in page order, as the brief sets them (workshop has no chapter of its own). */
const ORDER = ['living', 'dining', 'kitchens', 'office', 'closets', 'details'] as const;
/** Time for a smooth chip jump to land and the observer to mark the chip (ms). */
const SETTLE_MS = 1200;
/** Widths to photograph: phone first (with a retina pixel ratio), then desktop. */
const VIEWPORTS = [
  { name: '390', width: 390, height: 844, deviceScaleFactor: 2 },
  { name: '1440', width: 1440, height: 900, deviceScaleFactor: 1 },
];
const label = (c: (typeof ORDER)[number]) => copy.categories[c];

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

test.describe('/collections', () => {
  test('chapters, photos, credits and client-mode hygiene', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto('/collections');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const body = await page.locator('body').innerText();
    expect(body).not.toContain('[[FILL');
    expect(await page.content()).not.toMatch(/tidwood/i);

    // Chapters in the brief's order, each with its title, makes list and every photo.
    const ids = await page.locator('.chapter').evaluateAll((els) => els.map((e) => e.id));
    expect(ids).toEqual(ORDER.map((c) => `room-${c}`));
    for (const c of collections) {
      const ch = page.locator(`#room-${c.category}`);
      await expect(ch.locator('h2')).toHaveText(copy.categories[c.category]);
      await expect(ch.locator('.chapter__makes li')).toHaveCount(c.makes.length);
      await expect(ch.locator('.plate img')).toHaveCount(c.photos.length);
    }
    // Every photo has its caption: the name and the line under it.
    for (const c of collections) {
      const captions = page.locator(`#room-${c.category} .plate__title`);
      await expect(captions).toHaveText(c.photos.map((p) => p.title));
    }
    // The index lists every chapter with its cover; every photo has alt text.
    await expect(page.locator('.cindex__list a')).toHaveCount(ORDER.length);
    await expect(page.locator('.cindex__list img')).toHaveCount(ORDER.length);
    expect(await page.locator('main img:not([alt]), main img[alt=""]').count()).toBe(0);
    // Only the first photos load eagerly; the chapters wait for the reader.
    expect(await page.locator('.plate img[loading="lazy"]').count()).toBeGreaterThan(20);

    // Honest about the photos: the note shows. The footer names no photographers (the client
    // will replace the photos).
    expect(body).toContain(copy.pieces.illustrative);
    await expect(page.locator('.pieces-footer a[href*="unsplash.com"]')).toHaveCount(0);
    // No piece pages any more: no link points to one.
    expect(await page.locator('a[href^="/collections/"]').count()).toBe(0);
    expect(problems).toEqual([]);
  });

  test('chips: jump to chapters, mark the current one, keep history clean', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto('/collections');
    await expect(page.locator('.room-chips a[aria-current="true"]')).toHaveText(copy.pieces.all);

    const historyBefore = await page.evaluate(() => history.length);
    for (const c of ORDER) {
      await chip(page, `room-${c}`);
      const current = page.locator(`.room-chips a[href="#room-${c}"]`);
      await expect(current).toHaveAttribute('aria-current', 'true');
      await expect(current).toContainText(label(c));
      await expect(page.locator('.room-chips a[aria-current="true"]')).toHaveCount(1);
      await expect(page.locator(`#room-${c} h2`)).toBeInViewport();
      await expect(page).toHaveURL(new RegExp(`#room-${c}$`));
    }
    // Chips replace the hash, so Back leaves the page.
    expect(await page.evaluate(() => history.length)).toBe(historyBefore);
    // The chips stick to the top while the chapters scroll under them.
    expect(await page.locator('.room-chips').evaluate((el) => el.getBoundingClientRect().top)).toBe(
      0,
    );
    expect(problems).toEqual([]);
  });

  test('chips scroll sideways on a phone, keeping the current one in view', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/collections');
    const strip = page.locator('.room-chips ul');
    expect(await strip.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await chip(page, 'room-details');
    await expect(page.locator('.room-chips a[href="#room-details"]')).toBeInViewport();
  });

  test('"Ask about…" prefills the form with the collection', async ({ page }) => {
    const problems = watchConsole(page);
    await page.goto('/collections');
    const name = label('kitchens');
    await page
      .locator('#room-kitchens')
      .getByRole('link', { name: copy.pieces.askAbout.replace('{name}', name.toLowerCase()) })
      .click();
    await expect(page).toHaveURL(/\?ask=kitchens#contact$/);
    await expect(page.locator('.contact__about')).toContainText(
      copy.contact.about.replace('{name}', name),
    );
    await expect(page.locator('input[name="piece"]')).toHaveValue('kitchens');
    await expect(page.locator('textarea[name="message"]')).toHaveValue(
      copy.contact.askMessage.replace('{name}', name),
    );
    expect(problems).toEqual([]);
  });

  test('the landing sections: reel, spots, materials, ways to begin, showrooms', async ({
    page,
  }) => {
    const problems = watchConsole(page);
    await page.goto('/collections');
    // The hero reel holds every collection's lead photo, one caption button each.
    await expect(page.locator('.reel__slide')).toHaveCount(ORDER.length);
    await expect(page.locator('.reel__dots button')).toHaveCount(ORDER.length);
    await page.locator('.reel__dots button').nth(2).click();
    await expect(page.locator('.reel__now')).toContainText(label('kitchens'));

    // A spot opens a card about the piece under it; Escape closes it.
    const spots = collections.flatMap((c) => c.photos.flatMap((p) => p.spots ?? []));
    await expect(page.locator('.spot')).toHaveCount(spots.length);
    const first = spots[0]!;
    const dot = page.getByRole('button', {
      name: copy.pieces.landing.spots.open.replace('{name}', first.title.toLowerCase()),
    });
    await dot.scrollIntoViewIfNeeded();
    await dot.click();
    const card = page.locator('.spot[data-open] .spot__card');
    await expect(card).toBeVisible();
    await expect(card).toContainText(first.note);
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);

    await expect(page.locator('.material')).toHaveCount(materials.length);
    await expect(page.locator('.showroom')).toHaveCount(branches.length);
    // "Book a visit" opens the form on its visit tab.
    await page.getByRole('link', { name: copy.contact.intents.visit }).first().click();
    await expect(page).toHaveURL(/\?intent=visit#contact$/);
    await expect(page.locator('input[name="intent"][value="visit"]')).toBeChecked();
    expect(problems).toEqual([]);
  });

  test('the story leads to /collections from its opening, its rooms and its end', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('.story-opening__browse')).toHaveAttribute('href', '/collections');
    await expect(page.locator('.room-panel__link--collection')).not.toHaveCount(0);
    await expect(page.locator('.teaser__rail a')).toHaveCount(ORDER.length);
    await expect(page.locator('.teaser__cta')).toHaveAttribute('href', '/collections');
  });

  test('the story header links to /collections', async ({ page }) => {
    await page.goto('/');
    const link = page.locator(`header a[href="/collections"]`);
    await expect(link).toContainText(copy.nav.pieces);
    // It invites a click: photos of the work turn inside it.
    await expect(link.locator('.collections-link__thumbs img')).toHaveCount(3);
  });

  test('photos open in a viewer that turns, saves and closes', async ({ page }) => {
    const problems = watchConsole(page);
    const g = copy.pieces.gallery;
    const total = collections.flatMap((c) => c.photos).length;
    await page.goto('/collections');
    await page.locator('#room-living .plate__open').first().click();
    const viewer = page.locator('dialog.viewer');
    await expect(viewer).toBeVisible();
    await expect(viewer.locator('.viewer__count')).toHaveText(
      g.counter.replace('{n}', '1').replace('{total}', String(total)),
    );
    await page.keyboard.press('ArrowRight');
    await expect(viewer.locator('.viewer__count')).toHaveText(
      g.counter.replace('{n}', '2').replace('{total}', String(total)),
    );
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(viewer.locator('.viewer__count')).toHaveText(
      g.counter.replace('{n}', String(total)).replace('{total}', String(total)),
    );
    // Save from the viewer; the plate's heart follows.
    await viewer.locator('.viewer__save').click();
    await expect(viewer.locator('.viewer__save')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    await expect(page).toHaveURL(/\/collections$/);
    await expect(page.locator('.plate__save[aria-pressed="true"]')).toHaveCount(1);
    // "Ask about this" goes to the form about the photo's collection.
    await page.locator('#room-kitchens .plate__open').first().click();
    await viewer.getByRole('link', { name: g.ask }).click();
    await expect(viewer).toBeHidden();
    await expect(page).toHaveURL(/\?ask=kitchens#contact$/);
    await expect(page.locator('input[name="piece"]')).toHaveValue('kitchens');
    expect(problems).toEqual([]);
  });

  test('a shortlist is kept, sent with the form and shared as a link', async ({ page }) => {
    const problems = watchConsole(page);
    const s = copy.pieces.shortlist;
    await page.goto('/collections');
    const hearts = page.locator('.plate__save');
    await hearts.nth(0).click();
    await hearts.nth(3).click();
    await expect(page.locator('.saved-pill__count')).toHaveText('2');
    // Kept on the device across a reload.
    await page.reload();
    await expect(page.locator('.saved-pill__count')).toHaveText('2');
    const ids = await page.evaluate(() => JSON.parse(localStorage.getItem('maika.shortlist.v1')!));
    expect(ids).toHaveLength(2);

    // The tray lists them; Send fills the form on the visit tab with the shortlist attached.
    await page.locator('.saved-pill').click();
    const tray = page.locator('dialog.tray');
    await expect(tray.locator('.tray__photo')).toHaveCount(2);
    await tray.getByRole('link', { name: s.send }).click();
    await expect(tray).toBeHidden();
    await expect(page).toHaveURL(/\?send=1#contact$/);
    await expect(page.locator('input[name="intent"][value="visit"]')).toBeChecked();
    await expect(page.locator('input[name="saved"]')).toHaveValue(ids.join(','));
    await expect(page.locator('input[name="date"]')).toBeVisible();
    await expect(page.locator('textarea[name="message"]')).toHaveValue(
      copy.contact.shortlistMessage,
    );
    await page.fill('input[name="name"]', 'Test visitor');
    await page.fill('input[name="email"]', 'visitor@example.com');
    await page.locator('label', { hasText: copy.contact.visit.times.morning }).click();
    await page.locator('.contact__submit button').click();
    await expect(page.locator('.contact__sent')).toHaveText(copy.contact.sent);

    // A shared link opens the tray on those photos for someone else, with "Keep these".
    await page.evaluate(() => localStorage.clear());
    await page.goto(`/collections?saved=${ids.join(',')},not-a-photo`);
    await expect(tray).toBeVisible();
    await expect(tray.locator('h2')).toHaveText(s.shared);
    await expect(tray.locator('.tray__photo')).toHaveCount(2);
    await tray.getByRole('button', { name: s.keep }).click();
    await expect(tray.locator('h2')).toHaveText(s.title);
    expect(await page.evaluate(() => localStorage.getItem('maika.shortlist.v1'))).toBe(
      JSON.stringify(ids),
    );
    expect(problems).toEqual([]);
  });

  test('the form books a visit or plans a project without a message', async ({ page }) => {
    await page.goto('/collections#contact');
    await page.locator('label', { hasText: copy.contact.intents.project }).click();
    await page.selectOption('select[name="room"]', 'dining');
    await page.locator('label', { hasText: copy.contact.project.whens.months }).click();
    await page.fill('input[name="name"]', 'Test visitor');
    await page.fill('input[name="email"]', 'visitor@example.com');
    await page.locator('.contact__submit button').click();
    await expect(page.locator('.contact__sent')).toHaveText(copy.contact.sent);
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

      await page.goto('/collections');
      await settle(page);
      await shot('hero');
      await page.locator('#collections').scrollIntoViewIfNeeded();
      await settle(page);
      await shot('index');
      for (const c of ['living', 'kitchens', 'office', 'details'] as const) {
        await chip(page, `room-${c}`);
        await settle(page);
        await shot(`room-${c}`);
      }
      for (const part of [
        'materials',
        'services',
        'pieces-closing',
        'process-strip',
        'showrooms',
        'pieces-footer',
      ] as const) {
        await page.locator(`.${part}`).scrollIntoViewIfNeeded();
        await settle(page);
        await shot(part.replace('pieces-', '').replace('-strip', ''));
      }
      await page.locator('#room-living .plate__open').first().click();
      await settle(page);
      await shot('viewer');
      await page.keyboard.press('Escape');
      await page.locator('.plate__save').nth(0).click();
      await page.locator('.plate__save').nth(2).click();
      await page.locator('.saved-pill').click();
      await settle(page);
      await shot('shortlist');
      await page.keyboard.press('Escape');
      await page.goto('/collections?send=1#contact');
      await page.locator('#contact').scrollIntoViewIfNeeded();
      await settle(page);
      await shot('contact-visit');
      await page.goto('/collections?ask=living#contact');
      await page.locator('#contact').scrollIntoViewIfNeeded();
      await settle(page);
      await shot('contact');
      await context.close();
    });
  }
});
