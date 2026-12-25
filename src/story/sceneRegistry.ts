/**
 * Every scene, the chapters it appears in, and how to load it. A scene mounts while any of its
 * chapters is within SCENE_MOUNT_DISTANCE of the camera's chapter, and its chunk is preloaded one
 * chapter earlier still (SCENE_PRELOAD_DISTANCE).
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { chapterIndexOf } from './chapters';
import type { ChapterId } from './timeline';

/** Chapters away from the camera at which a scene is mounted. */
export const SCENE_MOUNT_DISTANCE = 1;
/**
 * Medium and high tiers also mount the scene two chapters ahead: at once while the poster still
 * covers the canvas, later after LOOKAHEAD_DELAY_SECONDS in a chapter. Its loading, uploads and shader warm-up then happen during
 * the chapter before (the slow forest walk), not on the chapter change (the workshop mounting at
 * the dive cost 0.2-0.4 s of stalls, measured). Low (phones) keeps one chapter, for memory.
 */
export const SCENE_LOOKAHEAD_DISTANCE = 2;
export const LOOKAHEAD_DELAY_SECONDS = 3;
export const LOOKAHEAD_TIERS: readonly string[] = ['medium', 'high'];
/** Chapters away at which a scene's code (and later its assets) is fetched in the background. */
export const SCENE_PRELOAD_DISTANCE = 2;

export type SceneId = 'forest' | 'grain' | 'workshop' | 'showroom' | 'city';

interface SceneEntry {
  id: SceneId;
  chapters: ChapterId[];
  load: () => Promise<{ default: ComponentType }>;
}

const entries: SceneEntry[] = [
  { id: 'forest', chapters: ['forest'], load: () => import('@/scenes/forest') },
  { id: 'grain', chapters: ['grain'], load: () => import('@/scenes/grain') },
  {
    id: 'workshop',
    chapters: ['workshop', 'tableReveal'],
    load: () => import('@/scenes/workshop'),
  },
  {
    id: 'showroom',
    chapters: ['tableReveal', 'showroom'],
    load: () => import('@/scenes/showroom'),
  },
  { id: 'city', chapters: ['city'], load: () => import('@/scenes/city') },
];

export interface RegisteredScene extends SceneEntry {
  chapterIndices: number[];
  Component: LazyExoticComponent<ComponentType>;
}

export const SCENES: RegisteredScene[] = entries.map((e) => ({
  ...e,
  chapterIndices: e.chapters.map((c) => chapterIndexOf(c)),
  Component: lazy(e.load),
}));
