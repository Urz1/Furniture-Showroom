import { create } from 'zustand';
import { DEFAULT_TIER, type Tier } from '@/three/quality/tiers';
import type { TierSource } from '@/three/quality/detectTier';
import type { ChapterId } from '@/story/timeline';

/**
 * App-level state that React may render from. Scroll-driven values do NOT live here: they go in the
 * plain story state object so React never re-renders on scroll (see CLAUDE.md).
 */
export interface AppState {
  /** Id of the chapter the camera is in. null before the story engine starts. */
  chapter: ChapterId | null;
  /** Slug of the piece lifted in inspect mode, or null. */
  selectedPiece: string | null;
  tier: Tier;
  tierSource: TierSource;
  soundOn: boolean;
  /** True once the WebGL canvas has been created. */
  canvasReady: boolean;
  /** True once the scroll engine has read the real scroll position. */
  storyReady: boolean;
  /** True once the first scene has warmed up and gone smooth (SettleGate). The poster fades and
   *  the canvas shows when all three are true. */
  sceneSettled: boolean;
  /** Debug: the camera rig pauses and OrbitControls take over. */
  freeCamera: boolean;
  /** Showroom room the walk is nearest to (index into the rooms, one per branch). Changes only
   *  as the camera passes a doorway, so only then may React mount or unmount rooms. */
  room: number;
  setChapter: (chapter: ChapterId | null) => void;
  setSelectedPiece: (slug: string | null) => void;
  setTier: (tier: Tier, source: TierSource) => void;
  setSoundOn: (on: boolean) => void;
  setCanvasReady: (ready: boolean) => void;
  setStoryReady: (ready: boolean) => void;
  setSceneSettled: (settled: boolean) => void;
  setFreeCamera: (on: boolean) => void;
  setRoom: (room: number) => void;
}

export const useAppStore = create<AppState>()((set) => ({
  chapter: null,
  selectedPiece: null,
  tier: DEFAULT_TIER,
  tierSource: 'default',
  soundOn: false,
  canvasReady: false,
  storyReady: false,
  sceneSettled: false,
  freeCamera: false,
  room: 0,
  setChapter: (chapter) => set({ chapter }),
  setSelectedPiece: (selectedPiece) => set({ selectedPiece }),
  setTier: (tier, tierSource) => set({ tier, tierSource }),
  setSoundOn: (soundOn) => set({ soundOn }),
  setCanvasReady: (canvasReady) => set({ canvasReady }),
  setStoryReady: (storyReady) => set({ storyReady }),
  setSceneSettled: (sceneSettled) => set({ sceneSettled }),
  setFreeCamera: (freeCamera) => set({ freeCamera }),
  setRoom: (room) => set({ room }),
}));
