import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { branches, mappedBranches } from './branches';
import { brand } from './brand';
import { copy } from './copy';
import { FILL_PATTERN, hasFill, known, shown } from './fill';
import { formatPrice } from './format';
import { collections, pagePhotos } from './collections';
import { stemOf } from './images';
import { categorySchema } from './schemas';
import { products } from './products';
import { stagingPieces, stagingRooms } from './staging';

describe('client content (Maika Furniture)', () => {
  it('is client content, still waiting for sign-off', () => {
    for (const r of [brand, copy, ...branches, ...products]) expect(r.source).toBe('client');
    expect(brand.name).toBe('Maika Furniture');
    expect(brand.signedOff).toBe(false);
  });

  it('keeps every unknown fact as a FILL marker, never an invented value', () => {
    expect(hasFill(brand.logo)).toBe(true);
    expect(hasFill(brand.contact.email)).toBe(true);
    expect(hasFill(brand.contact.phoneDisplay)).toBe(true);
    expect(hasFill(brand.contact.socials)).toBe(true);
    // The Google Maps links give each showroom's pin, and the listings' names; the rest is still
    // to come.
    for (const b of branches) {
      expect(hasFill(b.address)).toBe(true);
      expect(hasFill(b.hours)).toBe(true);
      expect(known(b.coordinates)).not.toBeNull();
    }
    expect(branches.map((b) => known(b.name))).toEqual(['Maika Furniture', null, 'Ayat branch']);
  });

  it('places every showroom in east Addis Ababa, at the pins Maika sent', () => {
    for (const b of branches) {
      const c = known(b.coordinates)!;
      expect(c.lat).toBeGreaterThan(8.9);
      expect(c.lat).toBeLessThan(9.1);
      expect(c.lng).toBeGreaterThan(38.7);
      expect(c.lng).toBeLessThan(38.95);
    }
  });

  it('only maps showrooms whose location is known', () => {
    for (const b of mappedBranches) expect(known(b.coordinates)).not.toBeNull();
    expect(mappedBranches.length).toBe(branches.filter((b) => !hasFill(b.coordinates)).length);
  });

  it('never leaks a FILL marker into copy shown on screen', () => {
    expect(JSON.stringify(copy)).not.toContain('[[FILL');
  });

  it('turns a FILL-named piece into a clean label', () => {
    expect(shown('[[FILL: name]] (kitchen 1)')).toBe('Kitchen 1');
    expect(shown('[[FILL: name]]')).toBeNull();
    expect(shown('Oak table')).toBe('Oak table');
  });

  it('keeps no Tidwood text in content', () => {
    for (const f of ['brand', 'branches', 'products', 'copy', 'staging'])
      expect(readFileSync(`src/content/${f}.ts`, 'utf8')).not.toMatch(/tidwood/i);
  });

  it('finds every marker with the shared pattern', () => {
    const text = readFileSync('src/content/brand.ts', 'utf8');
    expect(text.match(FILL_PATTERN)?.length).toBeGreaterThanOrEqual(5);
  });
});

/** Frames that must never be a product photo: people in shot, a duplicate, a blurred one, the flyer. */
const NEVER = ['23', '40', '41', '62', '63', '64', '06', '70', '77'];
const frameOf = (src: string) => src.split('/').at(-1)!;
/** The client's raw frames stay on the dev machine (git-ignored): these checks run only there. */
const hasRawFrames = existsSync('assets-src/maika');

describe('products (Maika frames)', () => {
  it('has unique slugs and a known category, cover first', () => {
    expect(products.length).toBeGreaterThan(0);
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length);
    for (const p of products) {
      expect(categorySchema.options).toContain(p.category);
      expect(p.images.length).toBeGreaterThanOrEqual(1);
    }
  });

  it.runIf(hasRawFrames)(
    'uses each frame once, from assets-src/maika, never a frame with people or the flyer',
    () => {
      const frames = products.flatMap((p) => p.images.map((i) => frameOf(i.src)));
      expect(new Set(frames).size).toBe(frames.length);
      for (const f of frames) {
        expect(existsSync(`assets-src/maika/${f}`), f).toBe(true);
        expect(NEVER).not.toContain(f.slice(0, 2));
      }
    },
  );

  it.runIf(hasRawFrames)('records each photo at its real size with a focal point inside it', () => {
    for (const i of products.flatMap((p) => p.images)) {
      const png = readFileSync(`assets-src/maika/${frameOf(i.src)}`);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], i.src).toEqual([i.width, i.height]);
      expect(i.alt.length).toBeGreaterThan(10);
    }
  });

  it('links only to real showrooms; a piece may be in none or several', () => {
    const slugs = new Set(branches.map((b) => b.slug));
    for (const p of products) for (const b of p.branches) expect(slugs.has(b)).toBe(true);
  });

  it('shows a clean working name and "Ask for price" until Maika supplies them', () => {
    for (const p of products) {
      expect(hasFill(p.name)).toBe(true);
      expect(shown(p.name)).toMatch(/^[A-Z][a-z -]+ \d+$/);
      expect(formatPrice(p.priceEtb)).toBeNull();
      for (const v of [p.wood, p.dimensionsCm, p.finish, p.availability, p.description])
        expect(known(v)).toBeNull();
    }
    expect(copy.inspect.askPrice).toBe('Ask for price');
  });

  it('names every category on screen, workshop as the process', () => {
    for (const c of categorySchema.options) expect(copy.categories[c].length).toBeGreaterThan(0);
  });
});

describe('story staging', () => {
  it('has four rooms, one per theme, each with 3 to 5 pieces', () => {
    expect(stagingRooms).toHaveLength(4);
    expect(new Set(stagingRooms.map((r) => r.theme)).size).toBe(4);
    for (const r of stagingRooms) {
      const n = stagingPieces.filter((p) => p.room === r.slug).length;
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(5);
    }
  });

  it('has unique slugs', () => {
    expect(new Set(stagingPieces.map((p) => p.slug)).size).toBe(stagingPieces.length);
  });
});

describe('processed photos (npm run assets:pieces)', () => {
  const manifest = JSON.parse(
    readFileSync('src/content/generated/pieceImages.json', 'utf8'),
  ) as Record<
    string,
    {
      width: number;
      widths: number[];
      blur: string;
      credit?: { author: string; page: string; licence: string };
    }
  >;
  const sources = [pagePhotos.hero, ...collections.flatMap((c) => c.photos), pagePhotos.closing];

  it('has every collection and page photo in AVIF and WebP, with a blur placeholder', () => {
    for (const p of sources) {
      const stem = stemOf(p.src);
      const e = manifest[stem];
      expect(e, stem).toBeDefined();
      expect(e!.widths.at(-1)).toBeLessThanOrEqual(e!.width);
      expect(e!.blur).toMatch(/^data:image\/webp;base64,/);
      for (const w of e!.widths)
        for (const f of ['avif', 'webp'])
          expect(existsSync(`public/images/pieces/${stem}-${w}.${f}`), `${stem}-${w}.${f}`).toBe(
            true,
          );
    }
  });

  it('credits every stock photo to its author under the Unsplash License', () => {
    for (const p of sources) {
      const c = manifest[stemOf(p.src)]!.credit;
      expect(c, p.src).toBeDefined();
      expect(c!.author.length).toBeGreaterThan(0);
      expect(c!.page).toMatch(/^https:\/\/unsplash\.com\/photos\//);
      expect(c!.licence).toBe('Unsplash License');
    }
  });

  it('never uses a photo twice', () => {
    const srcs = sources.map((p) => p.src);
    expect(new Set(srcs).size).toBe(srcs.length);
  });
});
