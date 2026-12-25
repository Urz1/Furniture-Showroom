import { describe, expect, it } from 'vitest';
import {
  chapterAt,
  chapterIndexAt,
  chapterProgress,
  isSceneAhead,
  isSceneNear,
  storyLineOpacity,
  trapezoidWeight,
} from './chapters';
import { BEATS, CAMERA_KEYFRAMES, CAMERA_OVERRIDES, CHAPTERS, STORY_LINES } from './timeline';
import { copy } from '@/content/copy';
import { storyKeyframes } from './cameraPathStore';

describe('chapter config', () => {
  it('tiles 0..1 with no gaps or overlaps', () => {
    expect(CHAPTERS[0]!.start).toBe(0);
    expect(CHAPTERS.at(-1)!.end).toBe(1);
    for (let i = 1; i < CHAPTERS.length; i++) expect(CHAPTERS[i]!.start).toBe(CHAPTERS[i - 1]!.end);
    for (const c of CHAPTERS) expect(c.end).toBeGreaterThan(c.start);
  });

  it('keyframes are sorted, in range, and inside their own chapter', () => {
    // The whole path: timeline.ts plus the generated showroom walk and city rise.
    const keys = storyKeyframes();
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i]!.at).toBeGreaterThan(keys[i - 1]!.at);
    }
    expect(keys[0]!.at).toBe(0);
    expect(keys.at(-1)!.at).toBe(1);
    expect(CAMERA_KEYFRAMES[0]!.at).toBe(0);
    for (const k of keys) {
      const c = CHAPTERS.find((ch) => ch.id === k.chapter)!;
      expect(k.at).toBeGreaterThanOrEqual(c.start);
      expect(k.at).toBeLessThanOrEqual(c.end);
    }
  });

  it('beats, lines and overrides are valid ranges', () => {
    for (const r of [...Object.values(BEATS), ...Object.values(STORY_LINES), ...CAMERA_OVERRIDES]) {
      expect(r.start).toBeGreaterThanOrEqual(0);
      expect(r.end).toBeLessThanOrEqual(1);
      expect(r.end).toBeGreaterThan(r.start);
    }
  });

  it('every story line has copy and every copy line has a range', () => {
    const lineIds = Object.keys(STORY_LINES).sort();
    expect(copy.storyLines.map((l) => l.beat).sort()).toEqual(lineIds);
  });
});

describe('chapterAt', () => {
  it('finds the chapter at boundaries ([start, end), last includes 1)', () => {
    expect(chapterAt(0).id).toBe('forest');
    expect(chapterAt(0.1799).id).toBe('forest');
    expect(chapterAt(0.18).id).toBe('grain');
    expect(chapterAt(0.62).id).toBe('showroom');
    expect(chapterAt(1).id).toBe('city');
  });
  it('clamps out-of-range progress', () => {
    expect(chapterIndexAt(-0.5)).toBe(0);
    expect(chapterIndexAt(7)).toBe(CHAPTERS.length - 1);
  });
  it('matches a linear scan everywhere', () => {
    for (let p = 0; p <= 1; p += 0.0037) {
      const linear = CHAPTERS.findLastIndex((c) => c.start <= p);
      expect(chapterIndexAt(p)).toBe(linear);
    }
  });
});

describe('chapterProgress', () => {
  it('is 0 at start, 1 at end, linear in between', () => {
    const c = CHAPTERS[2]!;
    expect(chapterProgress(c.start, c)).toBe(0);
    expect(chapterProgress(c.end, c)).toBe(1);
    expect(chapterProgress((c.start + c.end) / 2, c)).toBeCloseTo(0.5);
  });
});

describe('trapezoidWeight', () => {
  it('is 0 outside, 1 in the middle, smooth at the edges', () => {
    expect(trapezoidWeight(0.1, 0.2, 0.6, 0.05)).toBe(0);
    expect(trapezoidWeight(0.7, 0.2, 0.6, 0.05)).toBe(0);
    expect(trapezoidWeight(0.4, 0.2, 0.6, 0.05)).toBe(1);
    expect(trapezoidWeight(0.225, 0.2, 0.6, 0.05)).toBeCloseTo(0.5);
  });
});

describe('storyLineOpacity', () => {
  it('shows a line that starts at 0 immediately', () => {
    expect(storyLineOpacity(0, { start: 0, end: 0.1 }, 0.01)).toBe(1);
  });
  it('keeps a line that ends at 1 visible at the end', () => {
    expect(storyLineOpacity(1, { start: 0.9, end: 1 }, 0.01)).toBe(1);
  });
  it('fades in and out otherwise', () => {
    const r = { start: 0.2, end: 0.4 };
    expect(storyLineOpacity(0.19, r, 0.01)).toBe(0);
    expect(storyLineOpacity(0.205, r, 0.01)).toBeCloseTo(0.5);
    expect(storyLineOpacity(0.3, r, 0.01)).toBe(1);
    expect(storyLineOpacity(0.41, r, 0.01)).toBe(0);
  });
});

describe('isSceneNear', () => {
  it('mounts scenes within one chapter', () => {
    expect(isSceneNear([2, 3], 1)).toBe(true);
    expect(isSceneNear([2, 3], 4)).toBe(true);
    expect(isSceneNear([2, 3], 5)).toBe(false);
    expect(isSceneNear([0], 2)).toBe(false);
  });
});

describe('isSceneAhead', () => {
  it('looks forward only, up to the distance', () => {
    expect(isSceneAhead([2, 3], 0, 2)).toBe(true);
    expect(isSceneAhead([3], 0, 2)).toBe(false);
    expect(isSceneAhead([0], 2, 2)).toBe(false);
    expect(isSceneAhead([2], 2, 2)).toBe(false);
  });
});
