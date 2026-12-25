/** Pure chapter, beat and override logic. No three.js, no DOM: unit-tested in chapters.test.ts. */
import { CHAPTERS, STORY_LINE_FADE, type Chapter, type ChapterId, type Range } from './timeline';

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Index of the chapter containing p. Chapters are [start, end); the last includes 1. */
export function chapterIndexAt(p: number, chapters: readonly Chapter[] = CHAPTERS): number {
  let lo = 0;
  let hi = chapters.length - 1;
  const x = clamp01(p);
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (chapters[mid]!.start <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function chapterAt(p: number, chapters: readonly Chapter[] = CHAPTERS): Chapter {
  return chapters[chapterIndexAt(p, chapters)]!;
}

/** 0..1 within the chapter. */
export function chapterProgress(p: number, chapter: Chapter): number {
  return clamp01((p - chapter.start) / (chapter.end - chapter.start));
}

export function chapterIndexOf(id: ChapterId, chapters: readonly Chapter[] = CHAPTERS): number {
  return chapters.findIndex((c) => c.id === id);
}

/** Linear 0..1 progress through a range. */
export function rangeProgress(p: number, range: Range): number {
  return clamp01((p - range.start) / (range.end - range.start));
}

/**
 * Smooth trapezoid: 0 outside [start, end], eases to 1 over `blend` after start, back to 0 over
 * `blend` before end. Used to blend camera overrides in and out.
 */
export function trapezoidWeight(p: number, start: number, end: number, blend: number): number {
  if (p <= start || p >= end) return 0;
  return smoothstep(start, start + blend, p) * (1 - smoothstep(end - blend, end, p));
}

/** Story line opacity. A line starting at 0 is visible at load; one ending at 1 stays at the end. */
export function storyLineOpacity(p: number, range: Range, fade = STORY_LINE_FADE): number {
  const fadeIn = range.start <= 0 ? 1 : smoothstep(range.start, range.start + fade, p);
  const fadeOut = range.end >= 1 ? 1 : 1 - smoothstep(range.end - fade, range.end, p);
  if (p < range.start || (range.end < 1 && p > range.end)) return 0;
  return fadeIn * fadeOut;
}

/**
 * Whether a scene spanning `sceneChapters` is mounted while the camera is in chapter `current`:
 * yes if any of its chapters is within `distance` chapters.
 */
/** True when one of the scene's chapters lies ahead of `current`, at most `distance` chapters on. */
export function isSceneAhead(
  sceneChapterIndices: readonly number[],
  current: number,
  distance: number,
): boolean {
  return sceneChapterIndices.some((i) => i > current && i - current <= distance);
}

export function isSceneNear(
  sceneChapterIndices: readonly number[],
  current: number,
  distance = 1,
): boolean {
  return sceneChapterIndices.some((i) => Math.abs(i - current) <= distance);
}
