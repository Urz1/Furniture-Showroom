import { describe, expect, it } from 'vitest';
import { checkMedia, mediaBudgetsSchema, type MediaReport } from './media';

const budgets = mediaBudgetsSchema.parse({
  sequenceKB: { low: 100, medium: 200, high: 300 },
  splatKB: { low: 50, medium: 100, high: 150 },
  photoKB: { low: 20, medium: 40, high: 60 },
  overrides: { long: { low: 1000, medium: 1000, high: 1000 } },
});

const report = (over: Partial<MediaReport>): MediaReport => ({
  kind: 'sequence',
  id: 'clip',
  source: 'assets-src/footage/x/clip.mp4',
  units: { low: 10, medium: 10, high: 10 },
  bytes: { low: 50 * 1024, medium: 150 * 1024, high: 250 * 1024 },
  ...over,
});

describe('media checks', () => {
  it('passes within budget with a listed source', () => {
    expect(checkMedia([report({})], budgets, '| clip.mp4 (123) |')).toEqual([]);
  });

  it('flags each tier over its budget', () => {
    const r = report({ bytes: { low: 120 * 1024, medium: 150 * 1024, high: 400 * 1024 } });
    const p = checkMedia([r], budgets, 'clip.mp4');
    expect(p).toHaveLength(2);
    expect(p[0]).toMatch(/low: 120 KB exceeds 100 KB/);
  });

  it('uses splat budgets for splats and per-id overrides', () => {
    const s = report({ kind: 'splat', id: 'stump', bytes: { low: 60 * 1024, medium: 1, high: 1 } });
    expect(checkMedia([s], budgets, 'clip.mp4')).toHaveLength(1);
    const long = report({ id: 'long', bytes: { low: 900 * 1024, medium: 1, high: 1 } });
    expect(checkMedia([long], budgets, 'clip.mp4')).toEqual([]);
  });

  it('uses photo budgets for photo sets and checks every source', () => {
    const set = report({
      kind: 'photos',
      id: 'forest-photos',
      source: 'assets-src/photos/a/a.jpeg',
      sources: ['assets-src/photos/a/a.jpeg', 'assets-src/photos/b/b.jpeg'],
      bytes: { low: 30 * 1024, medium: 1, high: 1 },
    });
    const p = checkMedia([set], budgets, 'a.jpeg');
    expect(p).toHaveLength(2);
    expect(p[0]).toMatch(/low: 30 KB exceeds 20 KB/);
    expect(p[1]).toMatch(/b\.jpeg is not in/);
  });

  it('requires the source in LICENSES.md', () => {
    expect(checkMedia([report({})], budgets, 'nothing here')[0]).toMatch(
      /not in assets-src\/LICENSES.md/,
    );
  });
});
