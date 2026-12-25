import { describe, expect, it } from 'vitest';
import { branches } from './branches';
import { brand } from './brand';
import { copy } from './copy';
import { products } from './products';

describe('demo content', () => {
  it('has 4 branches, one per room theme', () => {
    expect(branches).toHaveLength(4);
    expect(new Set(branches.map((b) => b.theme)).size).toBe(4);
  });

  it('has 3 to 5 products per branch, all linked to a real branch', () => {
    const slugs = new Set(branches.map((b) => b.slug));
    for (const p of products) expect(slugs.has(p.branch)).toBe(true);
    for (const b of branches) {
      const count = products.filter((p) => p.branch === b.slug).length;
      expect(count).toBeGreaterThanOrEqual(3);
      expect(count).toBeLessThanOrEqual(5);
    }
  });

  it('has unique slugs', () => {
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length);
    expect(new Set(branches.map((b) => b.slug)).size).toBe(branches.length);
  });

  it('marks every record as demo and uses only example.com / non-dialable phone', () => {
    for (const r of [brand, copy, ...branches, ...products]) expect(r.source).toBe('demo');
    expect(brand.contact.email.endsWith('@example.com')).toBe(true);
    expect(new URL(brand.contact.site).hostname.endsWith('example.com')).toBe(true);
    expect(brand.contact.phoneIsDemo).toBe(true);
    expect(brand.contact.formEndpoint).toBe('stub');
  });

  it('never contains a raw FILL marker', () => {
    const all = JSON.stringify([brand, copy, branches, products]);
    expect(all).not.toContain('[[FILL');
  });
});
