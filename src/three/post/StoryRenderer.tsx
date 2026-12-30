'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { realMap } from '@/store/realMap';
import { useEffect, useMemo } from 'react';
import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  OrthographicCamera,
  Scene,
  Vector2,
  Vector3,
  type Camera,
  type Object3D,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { GRAIN, GRAIN_TIER_DOF } from '@/scenes/grain/config';
import { grainFocus } from '@/scenes/grain/grainWood';
import { SHOWROOM } from '@/scenes/showroom/config';
import { rangeProgress } from '@/story/chapters';
import { storyState } from '@/story/storyState';
import {
  GRAIN_SURFACE,
  CITY_HANDOVER,
  HANDOVER,
  TABLE_HANDOVER,
  TABLE_MACRO_FOCUS,
  type Range,
} from '@/story/timeline';
import { useAppStore } from '@/store/useAppStore';
import { TIER_SETTINGS, TOUCH_SETTINGS, type Tier } from '@/three/quality/tiers';
import { isTouchScreen } from '@/three/quality/touch';
import { STREAMING } from '@/three/config';
import {
  drainGpuWork,
  drainUploads,
  uploadsPending,
  uploadsQueued,
} from '@/three/loaders/uploadQueue';
import { equirectPmremSize, PMREM_DEFAULT_SIZE, warmPmrem } from '@/three/pmrem';
import { createDisplayTarget } from './displayTarget';
import { createCompositeMaterial } from './grainWipe';
import {
  heroSurface,
  MAX_ROOMS,
  renderStats,
  roomLayers,
  roomMix,
  showAll,
  showOnly,
  showRoom,
  worlds,
  type WorldId,
} from './worlds';

/** Below this depth-of-field weight the off-screen path is skipped entirely. */
const DOF_EPSILON = 0.001;
/** A doorway blend this close to 0 or 1 draws only the one room (no off-screen work). */
const ROOM_EPSILON = 0.002;
/** useFrame priority above 0: R3F stops rendering on its own and this component owns the frame. */
const RENDER_PRIORITY = 1;
/** Composite blend kinds (uKind in grainWipe.ts). */
const KIND = { grain: 0, radial: 1, crossfade: 2, whiteOut: 3 } as const;
/** Worlds in story order (each hands over to the next). */
const ORDER: readonly WorldId[] = ['forest', 'workshop', 'showroom', 'city'];

const grainSurface = new Vector3(...GRAIN_SURFACE);
const tableFocus = new Vector3(...TABLE_MACRO_FOCUS);
const grainObjInv = new Matrix4().makeTranslation(
  -GRAIN_SURFACE[0],
  -GRAIN_SURFACE[1],
  -GRAIN_SURFACE[2],
);
const scratch = { size: new Vector2(), dir: new Vector3(), hidden: [] as Object3D[] };
const smooth = (t: number) => t * t * (3 - 2 * t);

interface Transition {
  from: WorldId;
  to: WorldId;
  range: Range;
  kind: number;
}

/** The hand-overs for a tier: forest -> workshop on the grain, workshop -> showroom on the
 *  table top, showroom -> city through a soft white-out at the ceiling. */
function transitionsFor(tier: Tier): readonly Transition[] {
  const low = tier === 'low';
  return [
    { from: 'forest', to: 'workshop', range: HANDOVER[low ? 'low' : 'high'], kind: KIND.grain },
    {
      from: 'workshop',
      to: 'showroom',
      range: TABLE_HANDOVER[low ? 'low' : 'high'],
      kind: low ? KIND.crossfade : KIND.radial,
    },
    {
      from: 'showroom',
      to: 'city',
      range: CITY_HANDOVER[low ? 'low' : 'high'],
      kind: KIND.whiteOut,
    },
  ];
}

/** Big triangle covering the screen (cheaper than a quad: no diagonal seam). */
function fullScreenTriangle(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  g.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return g;
}

/** The scene's own reflections (whichever scene owns scene.environment), read each frame. */
const base = { environment: null as Texture | null, intensity: 1 };

/** The room the showroom shows when it draws one room: the nearer side of the doorway blend. */
const currentRoom = () => (roomMix.mix < 0.5 ? roomMix.a : roomMix.b);

/** Points scene.environment at this world's reflections for its pass (or the scene's own); in
 *  the showroom, the shown room's own (its photo's light). */
/** Worlds drawn last frame (warm-up may block only on these during multi-pass frames). */
const drawnWorlds = new Set<WorldId>();

function applyEnvironment(scene: Scene, id: WorldId, room = -1): void {
  const layer = id === 'showroom' && room >= 0 ? roomLayers[room] : null;
  const slot = layer?.environment ? layer : worlds[id];
  scene.environment = slot.environment ?? base.environment;
  scene.environmentIntensity = slot.environment ? slot.environmentIntensity : base.intensity;
}

/** Shows one world for a pass (in the showroom, one room of it) and its reflections. */
function showWorld(scene: Scene, id: WorldId, room = currentRoom()): void {
  drawnWorlds.add(id);
  showOnly(id);
  if (id === 'showroom') {
    showRoom(room);
    // The hero table stands in the first room only: no other room's picture may show it.
    if (worlds.hero.root) worlds.hero.root.visible = room <= 0;
  }
  applyEnvironment(scene, id, id === 'showroom' ? room : -1);
}

function restoreEnvironment(scene: Scene): void {
  scene.environment = base.environment;
  scene.environmentIntensity = base.intensity;
}

function renderInto(gl: WebGLRenderer, scene: Scene, camera: Camera, target: WebGLRenderTarget) {
  gl.setRenderTarget(target);
  gl.render(scene, camera);
}

/** View depth (m) along the camera's forward axis to the hero wood's plane (grainFocus); the
 *  distance to it if the ray misses. */
function focusDistance(camera: PerspectiveCamera): number {
  const dir = camera.getWorldDirection(scratch.dir);
  if (dir.y < -1e-4) {
    const t = (grainFocus.y - camera.position.y) / dir.y;
    if (t > 0) return t;
  }
  return camera.position.distanceTo(grainFocus);
}

/**
 * Warm-up, so no shader compiles (or waits on a compile) mid-story. Whenever a root, a room or a
 * world's reflections are newly registered, or a world's meshes or materials change (checked every
 * STREAMING.warmScanFrames), that world (each showroom room on its own) is queued and handled one
 * per frame, so a scene arriving costs several short frames, not one long one:
 * 1. compile: the world's materials are compiled lit as in its own pass, including parts that
 *    start hidden (exploded table parts, the cloth). Other worlds and rooms are detached for that
 *    moment, so only this world's materials compile (compile() visits every material in the
 *    scene, hidden or not, and would otherwise build each world under every other world's
 *    lights). With KHR_parallel_shader_compile this does not wait at all.
 * 2. render: STREAMING.warmRenderDelaySeconds after its compile, once no texture is waiting to
 *    upload (or STREAMING.warmRenderMaxWaitSeconds after it, whatever is uploading), the world is drawn once into a 1x1 display target with culling off. That compiles
 *    what compile() cannot reach (the shadow pass's depth shaders) and takes the wait for the
 *    driver's link while the world is still a chapter away, instead of on the frame it first shows.
 * Only the world that changed is warmed again: re-queueing every world on any change (a showroom
 * piece loading during the workshop) kept restarting the queue on a phone, so its renders never
 * ran and each world compiled on first sight instead (0.2-0.9 s stalls, measured on a Mali-G68).
 * Lights keep their own visibility throughout: un-hiding one would compile the wrong light count.
 */
interface WarmTask {
  id: WorldId;
  room: number;
  /** When the render step may run (ms, performance.now). */
  at: number;
}
/** Over-budget frames in a row that skipped their upload step (STREAMING.busyFrameMaxSkips). */
const uploadSkips = { count: 0 };

const warm = {
  compile: [] as WarmTask[],
  render: [] as WarmTask[],
  /** Async compiles in flight. */
  pending: 0,
  /** Frames since the last scan for changed worlds. */
  scanFrames: 0,
  /** Each world's last scanned signature (meshes, materials, their versions). */
  signature: { forest: 0, workshop: 0, showroom: 0, city: 0 } as Record<WorldId, number>,
  /** The same for everything outside the world roots. */
  looseSignature: 0,
  target: null as WebGLRenderTarget | null,
  culled: [] as Object3D[],
  detached: [] as Object3D[],
  parents: [] as Object3D[],
};

function detach(o: Object3D | null | undefined): void {
  const parent = o?.parent;
  if (!o || !parent) return;
  parent.remove(o);
  warm.detached.push(o);
  warm.parents.push(parent);
}

/** Leaves only world `id` (room `room`) in the scene, every hidden mesh in it made visible. */
function exposeWorld(scene: Scene, id: WorldId, room: number, noCull: boolean): boolean {
  const root = worlds[id].root;
  if (!root) return false;
  showWorld(scene, id, room);
  for (const other of ORDER) if (other !== id) detach(worlds[other].root);
  if (id === 'forest' || id === 'city') detach(worlds.hero.root);
  if (id === 'showroom') {
    for (let i = 0; i < MAX_ROOMS; i++) if (i !== room) detach(roomLayers[i]?.root);
    // The hero table stands in the first room only.
    if (room > 0) detach(worlds.hero.root);
  }
  const hidden = scratch.hidden;
  hidden.length = 0;
  warm.culled.length = 0;
  const roots = id === 'forest' || id === 'city' ? [root] : [root, worlds.hero.root];
  for (const r of roots)
    r?.traverse((o) => {
      if (!o.visible && !(o as { isLight?: boolean }).isLight) {
        hidden.push(o);
        o.visible = true;
      }
      if (noCull && o.frustumCulled) {
        warm.culled.push(o);
        o.frustumCulled = false;
      }
    });
  return true;
}

function restoreExposed(): void {
  for (const o of scratch.hidden) o.visible = false;
  for (const o of warm.culled) o.frustumCulled = true;
  scratch.hidden.length = 0;
  warm.culled.length = 0;
  // Back in reverse order, so every parent gets its children back as they were.
  for (let i = warm.detached.length - 1; i >= 0; i--) warm.parents[i]!.add(warm.detached[i]!);
  warm.detached.length = 0;
  warm.parents.length = 0;
}

function dropTasks(list: WarmTask[], id: WorldId): void {
  for (let i = list.length - 1; i >= 0; i--) if (list[i]!.id === id) list.splice(i, 1);
}

/** Queues world `id` (every room, for the showroom) to compile, and drops its pending renders. */
function queueWorld(id: WorldId): void {
  if (!worlds[id].root) return;
  warm.signature[id] = signWorld(id);
  dropTasks(warm.compile, id);
  dropTasks(warm.render, id);
  if (id !== 'showroom') warm.compile.push({ id, room: -1, at: 0 });
  else
    for (let i = 0; i < MAX_ROOMS; i++)
      if (roomLayers[i]) warm.compile.push({ id, room: i, at: 0 });
}

/**
 * A world's signature: every mesh and material in it with their versions, and every light with
 * its visibility and shadow (a light switched on changes every lit shader). Allocation-free.
 * Hashed FNV-style (16777619 is the 32-bit FNV prime); the small multipliers only keep the
 * fields of one object from cancelling out.
 */
const sig = { h: 0 };
type Signed = Object3D & {
  isMesh?: boolean;
  isLight?: boolean;
  material?: { id: number; version: number; map?: unknown } | { id: number; version: number }[];
};
function signObject(o: Object3D): void {
  if ((o as Signed).isLight) {
    sig.h = Math.imul(sig.h ^ (o.id * 4 + (o.visible ? 2 : 0) + (o.castShadow ? 1 : 0)), 16777619);
    return;
  }
  const m = (o as Signed).material;
  if (!(o as Signed).isMesh || !m) return;
  let h = Math.imul(sig.h ^ o.id, 16777619);
  if (Array.isArray(m)) for (const x of m) h = Math.imul(h ^ (x.id * 31 + x.version), 16777619);
  else h = Math.imul(h ^ (m.id * 31 + m.version + ('map' in m && m.map ? 7 : 0)), 16777619);
  sig.h = h;
}
function signWorld(id: WorldId): number {
  sig.h = 0;
  worlds[id].root?.traverse(signObject);
  if (id === 'workshop' || id === 'showroom') worlds.hero.root?.traverse(signObject);
  if (id === 'showroom') for (const l of roomLayers) l?.root.traverse(signObject);
  return sig.h;
}

/** Whether `o` is a world root or a showroom room (signed with its own world, not as loose). */
function isRoot(o: Object3D): boolean {
  for (const id of ORDER) if (worlds[id].root === o) return true;
  if (worlds.hero.root === o) return true;
  for (const l of roomLayers) if (l?.root === o) return true;
  return false;
}
function signLoose(o: Object3D): void {
  if (isRoot(o)) return;
  signObject(o);
  const c = o.children;
  for (let i = 0; i < c.length; i++) signLoose(c[i]!);
}

/**
 * Queues every world whose meshes, materials or lights changed since the last scan. What sits
 * outside every root (the grain chapter's wood, the macro light) draws in every world's pass, so
 * a change there queues them all.
 */
function scanWorlds(scene: Scene): void {
  sig.h = 0;
  signLoose(scene);
  if (sig.h !== warm.looseSignature) {
    warm.looseSignature = sig.h;
    renderStats.warmRescans++;
    renderStats.lastRescan = 'loose';
    for (const id of ORDER) queueWorld(id);
    return;
  }
  for (const id of ORDER) {
    if (!worlds[id].root) continue;
    if (signWorld(id) === warm.signature[id]) continue;
    renderStats.warmRescans++;
    renderStats.lastRescan = id;
    queueWorld(id);
  }
}

/** Next warm-up task; when `busy`, the next one for a world drawn last frame, if any. */
function takeTask(list: WarmTask[], busy: boolean, now: number): WarmTask | undefined {
  for (let i = 0; i < list.length; i++) {
    const t = list[i]!;
    if (t.at <= now && (!busy || drawnWorlds.has(t.id))) return list.splice(i, 1)[0];
  }
  return undefined;
}

function parallelCompile(gl: WebGLRenderer): boolean {
  return gl.extensions.has('KHR_parallel_shader_compile');
}

function warmUp(gl: WebGLRenderer, scene: Scene, camera: Camera): void {
  let requested = false;
  for (const id of ORDER) {
    if (!worlds[id].needsWarmup) continue;
    worlds[id].needsWarmup = false;
    queueWorld(id);
    requested = true;
  }
  if (worlds.hero.needsWarmup) {
    worlds.hero.needsWarmup = false;
    // The hero table joins the workshop's and the showroom's passes.
    queueWorld('workshop');
    queueWorld('showroom');
    requested = true;
  }
  if (requested) renderStats.warmups++;
  if (++warm.scanFrames >= STREAMING.warmScanFrames) {
    warm.scanFrames = 0;
    scanWorlds(scene);
  }
  renderStats.warming = warm.compile.length > 0 || warm.render.length > 0 || warm.pending > 0;
  renderStats.warmCompiles = warm.compile.length;
  renderStats.warmRendersQueued = warm.render.length;
  // A blocking compile or render on a multi-pass frame (the dive, a hand-over) stalls the most
  // expensive frames of the story: there, only warm the worlds being drawn, and leave worlds
  // further ahead (mounted early by lookahead) for the next single-pass frames.
  const busy = renderStats.passes > 1 && !parallelCompile(gl);
  const now = performance.now();
  const task = takeTask(warm.compile, busy, now);
  if (task) {
    if (exposeWorld(scene, task.id, task.room, false)) {
      if (parallelCompile(gl)) {
        warm.pending++;
        void gl
          .compileAsync(scene, camera)
          .catch(() => undefined)
          .finally(() => warm.pending--);
      } else gl.compile(scene, camera);
      restoreExposed();
      task.at = now + STREAMING.warmRenderDelaySeconds * 1000;
      warm.render.push(task);
    }
  } else {
    if (warm.render.length === 0 || warm.pending > 0) return;
    // Wait for the upload queue to empty (a render uploads whatever it draws whole), but not for
    // ever: while the next scenes stream in, the queue is rarely empty for long, and a world left
    // unwarmed compiles on the frame it first shows instead.
    const uploading = uploadsPending();
    const r = takeTask(
      warm.render,
      busy,
      uploading ? now - STREAMING.warmRenderMaxWaitSeconds * 1000 : now,
    );
    if (!r) return;
    warm.target ??= createDisplayTarget();
    const previous = gl.getRenderTarget();
    gl.setRenderTarget(warm.target);
    if (exposeWorld(scene, r.id, r.room, true)) {
      gl.render(scene, camera);
      restoreExposed();
    }
    gl.setRenderTarget(previous);
    if (warm.render.length === 0) renderStats.warmRenders++;
  }
  showRoom(currentRoom());
  restoreEnvironment(scene);
}

type Pipe = ReturnType<typeof createPipe>;

function createPipe(tier: Tier, dof: boolean) {
  const material = createCompositeMaterial(tier, { dof, surface: grainSurface });
  const geometry = fullScreenTriangle();
  const quad = new Mesh(geometry, material);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  return {
    a: createDisplayTarget(),
    b: createDisplayTarget(),
    material,
    geometry,
    scene,
    camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1),
    transitions: transitionsFor(tier),
    // Touch screens draw off-screen passes smaller still (TOUCH_SETTINGS).
    scale: Math.min(
      TIER_SETTINGS[tier].offscreenScale,
      isTouchScreen() ? TOUCH_SETTINGS.offscreenScale : 1,
    ),
  };
}

function disposePipe(pipe: Pipe): void {
  pipe.a.depthTexture?.dispose();
  pipe.b.depthTexture?.dispose();
  pipe.a.dispose();
  pipe.b.dispose();
  pipe.material.dispose();
  pipe.geometry.dispose();
}

function setInfoAutoReset(gl: WebGLRenderer, on: boolean): void {
  gl.info.autoReset = on;
}

/** Where the story is: one world, or a hand-over between two (mask 0..1). */
const where = { single: null as WorldId | null, transition: null as Transition | null, mask: 0 };

function locate(pipe: Pipe, p: number): void {
  where.single = ORDER[0]!;
  where.transition = null;
  where.mask = 0;
  for (const t of pipe.transitions) {
    if (p < t.range.start) return;
    if (p < t.range.end) {
      where.single = null;
      where.transition = t;
      where.mask = rangeProgress(p, t.range);
      const force = renderStats.forceWorld;
      if (force === t.from) where.single = t.from;
      else if (force === t.to) where.single = t.to;
      return;
    }
    where.single = t.to;
  }
}

/** Composite uniforms for a hand-over's kind (the grain wipe or the table-top growth). */
function setTransitionUniforms(pipe: Pipe, t: Transition, mask: number): void {
  const u = pipe.material.uniforms;
  u.uKind.value = t.kind;
  u.uMask.value = mask;
  if (t.kind === KIND.whiteOut || t.kind === KIND.crossfade) return;
  if (t.kind === KIND.grain) {
    u.uSurface.value.copy(grainSurface);
    u.uObjInv.value.copy(grainObjInv);
    u.uNoise.value = GRAIN.wipe.noise;
    u.uNoiseFreq.value = GRAIN.wipe.noiseFreq;
    return;
  }
  const w = SHOWROOM.wipe;
  u.uSurface.value.copy(tableFocus);
  u.uCentre.value.copy(tableFocus);
  // The wood under the wipe is the hero board's own object space (it has moved since the forest).
  if (heroSurface.object) u.uObjInv.value.copy(heroSurface.object.matrixWorld).invert();
  u.uRadius.value = w.radius[0] + (w.radius[1] - w.radius[0]) * Math.pow(mask, w.radiusCurve);
  u.uNoise.value = w.noise;
  u.uNoiseFreq.value = w.noiseFreq;
}

/** One frame: see StoryRenderer. Allocates nothing. */
function renderStoryFrame(
  pipe: Pipe,
  gl: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  dofTier: boolean,
  delta: number,
): void {
  gl.info.reset();
  const { material } = pipe;
  const u = material.uniforms;
  base.environment = scene.environment;
  base.intensity = scene.environmentIntensity;

  // Off-screen targets follow the drawing buffer (DPR included) at the tier's offscreenScale. The
  // blur radius stays in screen pixels (uTexel is the screen's), so depth of field looks the same.
  gl.getDrawingBufferSize(scratch.size);
  const { x: w, y: h } = scratch.size;
  const tw = Math.max(1, Math.round(w * pipe.scale));
  const th = Math.max(1, Math.round(h * pipe.scale));
  if (pipe.a.width !== tw || pipe.a.height !== th) {
    // New targets rather than setSize: resizing in place (adaptive resolution steps) left the
    // depth attachment at the old size for a frame ("framebuffer incomplete").
    for (const t of [pipe.a, pipe.b]) {
      t.depthTexture?.dispose();
      t.dispose();
    }
    pipe.a = createDisplayTarget();
    pipe.b = createDisplayTarget();
    pipe.a.setSize(tw, th);
    pipe.b.setSize(tw, th);
  }
  const { a, b } = pipe;
  u.uTexel.value.set(1 / w, 1 / h);

  // One heavy GPU job or one upload step per frame, ahead of first use (no stall on arrival). Not
  // on a multi-pass frame that is already over budget (the dive, a hand-over): what streams then
  // mostly belongs to worlds further ahead, and three still uploads anything drawn before its
  // turn. Never skipped more than STREAMING.busyFrameMaxSkips frames in a row, so a device that is
  // slow all through a hand-over still streams what the hand-over shows.
  const overBudget =
    renderStats.passes > 1 &&
    delta > STREAMING.busyFrameSeconds &&
    uploadSkips.count < STREAMING.busyFrameMaxSkips;
  uploadSkips.count = overBudget ? uploadSkips.count + 1 : 0;
  if (!overBudget && !drainGpuWork()) drainUploads(gl);
  renderStats.uploadsQueued = uploadsQueued();
  warmUp(gl, scene, camera);
  drawnWorlds.clear();

  locate(pipe, storyState.progress);
  const dof = dofTier ? smooth(storyState.scenes.grain.dof) : 0;
  renderStats.mask = where.transition ? where.mask : where.single === 'forest' ? 0 : 1;
  renderStats.dof = dof;

  const single = where.single;
  // At a doorway the showroom draws the room behind and the room ahead and crossfades them.
  const doorway =
    single === 'showroom' &&
    roomMix.a !== roomMix.b &&
    roomMix.mix > ROOM_EPSILON &&
    roomMix.mix < 1 - ROOM_EPSILON;
  if (single && !doorway && dof < DOF_EPSILON && !renderStats.forceOffscreen) {
    showWorld(scene, single);
    gl.setRenderTarget(null);
    gl.render(scene, camera);
    restoreEnvironment(scene);
    renderStats.passes = 1;
    renderStats.mode = single;
    return;
  }

  const t = where.transition;
  if (doorway) {
    showWorld(scene, 'showroom', roomMix.a);
    renderInto(gl, scene, camera, a);
    showWorld(scene, 'showroom', roomMix.b);
    renderInto(gl, scene, camera, b);
    u.uBlend.value = 1;
    u.uKind.value = KIND.crossfade;
    u.uMask.value = roomMix.mix;
    renderStats.passes = 3;
    renderStats.mode = 'doorway';
  } else if (single || !t) {
    const id = single ?? ORDER[0]!;
    showWorld(scene, id);
    renderInto(gl, scene, camera, a);
    u.uBlend.value = 0;
    renderStats.passes = 2;
    renderStats.mode = id;
  } else {
    showWorld(scene, t.from);
    renderInto(gl, scene, camera, a);
    showWorld(scene, t.to);
    renderInto(gl, scene, camera, b);
    u.uBlend.value = 1;
    setTransitionUniforms(pipe, t, where.mask);
    renderStats.passes = 3;
    renderStats.mode =
      t.kind === KIND.grain
        ? 'handover'
        : t.kind === KIND.whiteOut
          ? 'cityHandover'
          : 'tableHandover';
  }
  restoreEnvironment(scene);
  // Leave the world the camera is "in" visible between frames (raycasts, debug tools).
  showOnly(single ?? (where.mask < 0.5 ? t!.from : t!.to));
  showRoom(currentRoom());

  u.tA.value = a.texture;
  u.tB.value = b.texture;
  u.dA.value = a.depthTexture;
  u.dB.value = b.depthTexture;
  u.uInvProj.value.copy(camera.projectionMatrixInverse);
  u.uCamWorld.value.copy(camera.matrixWorld);
  u.uCamPos.value.setFromMatrixPosition(camera.matrixWorld);
  u.uNear.value = camera.near;
  u.uFar.value = camera.far;
  u.uDof.value = dof;
  u.uFocus.value = focusDistance(camera);
  // GRAIN.dof.maxBlur is in CSS pixels; the targets are in drawing-buffer pixels.
  u.uMaxBlur.value = GRAIN.dof.maxBlur * gl.getPixelRatio();
  gl.setRenderTarget(null);
  gl.render(pipe.scene, pipe.camera);
}

/**
 * Owns every frame. Normally a plain render to screen, exactly as R3F would. Two cases go
 * off-screen, into display targets that keep the on-screen look (displayTarget.ts):
 *
 * - Depth of field (high tier, macro shots): the one visible world -> target A -> composite.
 * - A hand-over window, the only time two worlds render: the earlier world -> A, the later one
 *   -> B, then the composite blends A into B (grainWipe.ts). Forest -> workshop wipes along the
 *   grain (HANDOVER); workshop -> showroom grows the room out of the table top (TABLE_HANDOVER).
 *
 * - A doorway inside the showroom: the room behind -> A, the room ahead -> B, crossfaded
 *   (roomMix). Each room is its own photo dome and light, so only one draws per pass.
 *
 * Outside the windows exactly one world root is visible, plus the hero table with every world
 * but the forest. Each world may bring its own reflections (worlds.ts), swapped in per pass.
 */
export function StoryRenderer() {
  const tier = useAppStore((s) => s.tier);
  const gl = useThree((s) => s.gl);
  const dofTier = GRAIN_TIER_DOF[tier];

  const pipe = useMemo(() => createPipe(tier, dofTier), [tier, dofTier]);

  useEffect(() => {
    // Count every pass of a frame (both worlds, shadow maps, composite) in gl.info; reset per frame.
    setInfoAutoReset(gl, false);
    // Start the composite's and PMREM's shader builds now, seconds before the first hand-over or
    // room light needs them (compile() only issues the link; nothing waits on it here).
    gl.compile(pipe.scene, pipe.camera);
    const cancelPmrem = warmPmrem(gl, [
      PMREM_DEFAULT_SIZE,
      equirectPmremSize(SHOWROOM.photo.lightWidth),
    ]);
    return () => {
      cancelPmrem();
      setInfoAutoReset(gl, true);
      disposePipe(pipe);
      warm.target?.dispose();
      warm.target = null;
      showAll();
    };
  }, [gl, pipe]);

  useFrame(({ scene, camera }, delta) => {
    // The real map (src/ui/RealMap.tsx) fully covers the canvas: nothing here would show.
    if (realMap.covering) {
      renderStats.mode = 'realMap';
      renderStats.passes = 0;
      gl.info.reset();
      return;
    }
    renderStoryFrame(pipe, gl, scene, camera as PerspectiveCamera, dofTier, delta);
  }, RENDER_PRIORITY);

  return null;
}
