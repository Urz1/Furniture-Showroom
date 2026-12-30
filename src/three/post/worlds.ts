/**
 * World roots for the hand-over renderer. The forest, the workshop and the showroom all share one
 * spot in space (the workshop plank lies exactly on the forest's cut face, see GRAIN_SURFACE, and
 * the showroom is built around the very table the workshop made), so they must never draw
 * together: StoryRenderer shows one world per render pass by toggling root `visible`.
 *
 * The hero table is its own root, drawn with the workshop and with the showroom (never with the
 * forest): it is the same object in both rooms, so the grain match cut is exact by construction.
 * Everything outside a world root (camera, macro light, other chapters) draws in every pass.
 */
import type { Group, Object3D, Texture } from 'three';

export const WORLD_IDS = ['forest', 'workshop', 'showroom', 'city'] as const;
export type WorldId = (typeof WORLD_IDS)[number];
/** Roots: the worlds plus the hero table, which joins every world but the forest. */
export type RootId = WorldId | 'hero';
const ROOT_IDS: readonly RootId[] = [...WORLD_IDS, 'hero'];

interface WorldSlot {
  root: Group | null;
  /** Set on register: the renderer compiles the world's shaders once before it is first shown. */
  needsWarmup: boolean;
  /** Reflections for this world's passes only (scene.environment is swapped per pass). */
  environment: Texture | null;
  environmentIntensity: number;
}

const slot = (): WorldSlot => ({
  root: null,
  needsWarmup: false,
  environment: null,
  environmentIntensity: 1,
});

export const worlds: Record<RootId, WorldSlot> = {
  forest: slot(),
  workshop: slot(),
  showroom: slot(),
  city: slot(),
  hero: slot(),
};

export function registerWorld(id: RootId, root: Group): () => void {
  worlds[id].root = root;
  worlds[id].needsWarmup = true;
  return () => {
    if (worlds[id].root === root) {
      worlds[id].root = null;
      worlds[id].needsWarmup = false;
    }
  };
}

/** Something new was added to a world (a room mounted): compile its shaders before it shows. */
export function requestWarmup(id: RootId): void {
  if (worlds[id].root) worlds[id].needsWarmup = true;
}

/** Gives a world its own reflections (null: leave scene.environment as it is). */
export function setWorldEnvironment(id: WorldId, env: Texture | null, intensity = 1): () => void {
  worlds[id].environment = env;
  worlds[id].environmentIntensity = intensity;
  // Its materials compile again with reflections on: do that before it is shown.
  worlds[id].needsWarmup = true;
  return () => {
    if (worlds[id].environment === env) worlds[id].environment = null;
  };
}

/**
 * Rooms inside the showroom world. Each room is a 360 photo on a dome around its own camera stop,
 * so two rooms must never draw in one pass either (their domes overlap): the renderer shows one
 * room layer per pass, with that room's own reflections. At a doorway it renders the room behind
 * and the room ahead in two passes and crossfades them (roomMix, written by the showroom).
 */
export interface RoomLayer {
  root: Group;
  environment: Texture | null;
  environmentIntensity: number;
}

/** Room layers by room index (a fixed-size list: the per-frame loop allocates nothing). */
export const MAX_ROOMS = 8;
export const roomLayers: (RoomLayer | null)[] = Array.from({ length: MAX_ROOMS }, () => null);

/** Which rooms the showroom shows this frame: room `a`, blending into room `b` by `mix` (0..1). */
export const roomMix = { a: 0, b: 0, mix: 0 };

export function registerRoomLayer(index: number, layer: RoomLayer): () => void {
  roomLayers[index] = layer;
  worlds.showroom.needsWarmup = true;
  return () => {
    if (roomLayers[index] === layer) roomLayers[index] = null;
  };
}

/** Shows only room `index` inside the showroom world (every layer when index is -1). */
export function showRoom(index: number): void {
  for (let i = 0; i < MAX_ROOMS; i++) {
    const l = roomLayers[i];
    if (l) l.root.visible = index < 0 || i === index;
  }
}

/** The hero board's top (the plank's long piece): the table-top hand-over reads its grain in the
 *  board's own object space. Set by the workshop's Plank. */
export const heroSurface = { object: null as Object3D | null };

/** Shows exactly one world (and the hero table with the workshop and the showroom). */
export function showOnly(id: WorldId | null): void {
  for (const r of ROOT_IDS) {
    const root = worlds[r].root;
    if (!root) continue;
    root.visible = r === 'hero' ? id === 'workshop' || id === 'showroom' : r === id;
  }
}

/** Every root visible again (on unmount of the renderer). */
export function showAll(): void {
  for (const r of ROOT_IDS) if (worlds[r].root) worlds[r].root!.visible = true;
}

/** What the renderer did last frame. Read by the debug panel and tests (window.__render). */
export const renderStats = {
  /** Scene renders last frame (1 = direct; 3 = both worlds + composite). */
  passes: 0,
  /** The single world shown, the hand-over in progress, or "realMap" when the real map
   *  (src/ui/RealMap.tsx) covers the canvas and nothing is drawn here. */
  mode: 'forest' as WorldId | 'handover' | 'tableHandover' | 'cityHandover' | 'doorway' | 'realMap',
  /** Hand-over mask 0..1 (0 = all the earlier world, 1 = all the later one). */
  mask: 0,
  /** Depth-of-field weight 0..1 applied last frame. */
  dof: 0,
  /** Shader warm-ups started (compile) and warm-up renders done since load. */
  warmups: 0,
  warmRenders: 0,
  /** Worlds queued again by the change scan (StoryRenderer scanWorlds), and the last one. */
  warmRescans: 0,
  lastRescan: '' as WorldId | 'loose' | '',
  /** Warm-up tasks waiting: compiles and renders. */
  warmCompiles: 0,
  warmRendersQueued: 0,
  /** A warm-up is under way (adaptive resolution ignores those frames). */
  warming: false,
  /** Upload steps and GPU jobs still queued (uploadQueue), for the debug panel and tests. */
  uploadsQueued: 0,
  /** Test hook: force one world on screen during a hand-over (null = normal). */
  forceWorld: null as WorldId | null,
  /** Test hook: send even plain frames through a display target (proves it matches the screen). */
  forceOffscreen: false,
};
