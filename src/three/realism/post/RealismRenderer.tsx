'use client';

/**
 * Owns the frame (useFrame priority 1, like src/three/post/StoryRenderer.tsx) and runs the shared
 * realism chain: views -> display target (colour + depth) -> physical DoF -> camera motion blur ->
 * grade -> screen. One grade, lens and shutter for every view, so footage, splats and meshes
 * share one camera.
 *
 * Not yet wired into the story (no scene changes in this step): StoryRenderer can adopt the same
 * passes later. Used by /lab/realism.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Matrix4,
  Mesh,
  OrthographicCamera,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Data3DTexture,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { LUTImageLoader } from 'three/examples/jsm/loaders/LUTImageLoader.js';
import { useAppStore } from '@/store/useAppStore';
import type { Tier } from '@/three/quality/tiers';
import { createDisplayTarget } from '@/three/post/displayTarget';
import { fStopOf } from '../camera/lens';
import { GRADE, LENS, SHUTTER } from '../config';
import {
  MAX_VIEWS,
  createBlurMaterial,
  createDofMaterial,
  createGradeMaterial,
  fullScreenTriangle,
} from './passes';

export interface RealismView {
  camera: PerspectiveCamera;
  /** Rect in 0..1 of the canvas: x, y (from the bottom), width, height. */
  rect: readonly [number, number, number, number];
  /** Scene to draw (default: the R3F scene). */
  scene?: Scene;
}

export interface RealismRendererProps {
  /** Views side by side (default: the R3F camera, full canvas). Up to MAX_VIEWS. */
  views?: readonly RealismView[];
  dof?: boolean;
  motionBlur?: boolean;
  grade?: boolean;
}

/** Per-frame stats for tests and the debug panel (window.__realism). */
export const realismStats = { passes: 0, blur: [0, 0, 0, 0], coc: 0, lutReady: false };

const RENDER_PRIORITY = 1;
/** Clamp for the frame delta used to scale motion to the shutter (s). */
const DELTA_RANGE = [1 / 240, 1 / 15] as const;

const scratch = {
  size: new Vector2(),
  p: new Vector3(),
  q: new Vector3(),
  dir: new Vector3(),
  vp: new Matrix4(),
};
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

let lutPromise: Promise<{ size: number; texture3D: Data3DTexture }> | null = null;
function loadLut() {
  lutPromise ??= new LUTImageLoader().loadAsync(GRADE.lut.url) as Promise<{
    size: number;
    texture3D: Data3DTexture;
  }>;
  return lutPromise;
}

function plainTarget(): WebGLRenderTarget {
  // Holds display-referred values as stored bytes, like the display target (no depth needed).
  const t = createDisplayTarget();
  t.depthTexture?.dispose();
  t.depthTexture = null;
  t.depthBuffer = false;
  return t;
}

function setViewRect(gl: WebGLRenderer, target: WebGLRenderTarget, rect: RealismView['rect']) {
  const w = target.width;
  const h = target.height;
  const x = Math.round(rect[0] * w);
  const y = Math.round(rect[1] * h);
  const rw = Math.round(rect[2] * w);
  const rh = Math.round(rect[3] * h);
  target.viewport.set(x, y, rw, rh);
  target.scissor.set(x, y, rw, rh);
  target.scissorTest = true;
  gl.setRenderTarget(target);
  return rh;
}

function createPipeline(dofTaps: number, blurSamples: number) {
  const quad = new Mesh(fullScreenTriangle());
  quad.frustumCulled = false;
  const post = new Scene();
  post.add(quad);
  return {
    a: createDisplayTarget(),
    b: plainTarget(),
    c: plainTarget(),
    quad,
    post,
    ortho: new OrthographicCamera(-1, 1, 1, -1, 0, 1),
    dof: createDofMaterial(dofTaps),
    blur: createBlurMaterial(blurSamples),
    grade: createGradeMaterial(),
    prev: Array.from({ length: MAX_VIEWS }, () => new Matrix4()),
    hasPrev: Array.from({ length: MAX_VIEWS }, () => false),
  };
}
type Pipeline = ReturnType<typeof createPipeline>;

/** The chain makes several gl.render calls a frame: count them all (reset once per frame in
 *  renderRealismFrame), as StoryRenderer does. Restores three's default on unmount. */
function keepFrameStats(gl: WebGLRenderer): () => void {
  gl.info.autoReset = false;
  return () => {
    gl.info.autoReset = true;
  };
}

function applyLut(res: Pipeline, lut: { size: number; texture3D: Data3DTexture }): void {
  res.grade.uniforms.tLut.value = lut.texture3D;
  res.grade.uniforms.uLutSize.value = lut.size;
  realismStats.lutReady = true;
}

function disposePipeline(res: Pipeline): void {
  res.a.dispose();
  res.b.dispose();
  res.c.dispose();
  res.quad.geometry.dispose();
  res.dof.dispose();
  res.blur.dispose();
  res.grade.dispose();
}

interface FrameContext {
  gl: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  views?: readonly RealismView[];
  tier: Tier;
  dof: boolean;
  motionBlur: boolean;
  grade: boolean;
  dofTaps: number;
  blurSamples: number;
  elapsed: number;
}

/** One frame of the chain (a module function: it mutates pipeline objects, never React state). */
function renderRealismFrame(res: Pipeline, ctx: FrameContext, delta: number): void {
  const { gl, scene, camera, views, tier, dof, motionBlur, grade, dofTaps, blurSamples } = ctx;
  const list = views ?? [{ camera: camera as PerspectiveCamera, rect: [0, 0, 1, 1] as const }];
  const count = Math.min(MAX_VIEWS, list.length);
  gl.getDrawingBufferSize(scratch.size);
  const w = scratch.size.x;
  const h = scratch.size.y;
  for (const t of [res.a, res.b, res.c]) if (t.width !== w || t.height !== h) t.setSize(w, h);
  const dpr = gl.getPixelRatio();
  const dt = Math.min(DELTA_RANGE[1], Math.max(DELTA_RANGE[0], delta));
  gl.info.reset();

  // 1. Views -> A (colour + depth).
  const du = res.dof.uniforms;
  const bu = res.blur.uniforms;
  for (let i = 0; i < count; i++) {
    const v = list[i]!;
    const cam = v.camera;
    const viewH = setViewRect(gl, res.a, v.rect);
    const aspect = (v.rect[2] * w) / (v.rect[3] * h);
    if (Math.abs(cam.aspect - aspect) > 1e-4) {
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
    gl.clear();
    gl.render(v.scene ?? scene, cam);

    du.uRect.value[i]!.set(...v.rect);
    bu.uRect.value[i]!.set(...v.rect);
    du.uLens.value[i]!.set(cam.getFocalLength(), fStopOf(cam), cam.focus, cam.getFilmHeight());
    du.uNearFar.value[i]!.set(cam.near, cam.far);

    // Motion: where the point at the focus distance moved on screen since last frame.
    const vp = scratch.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    bu.uInvViewProj.value[i]!.copy(vp).invert();
    if (!res.hasPrev[i]) res.prev[i]!.copy(vp);
    bu.uPrevViewProj.value[i]!.copy(res.prev[i]!);
    cam.getWorldDirection(scratch.dir);
    scratch.p.copy(cam.position).addScaledVector(scratch.dir, Math.max(cam.focus, cam.near * 2));
    scratch.q.copy(scratch.p).applyMatrix4(vp);
    scratch.p.applyMatrix4(res.prev[i]!);
    const movedPx = Math.hypot(scratch.q.x - scratch.p.x, scratch.q.y - scratch.p.y) * 0.5 * viewH;
    const toShutter = (SHUTTER.share * SHUTTER.frameInterval) / dt;
    const fade = smoothstep(
      SHUTTER.fadeInPx[0],
      SHUTTER.fadeInPx[1],
      movedPx * (SHUTTER.frameInterval / dt),
    );
    bu.uBlurScale.value[i] = motionBlur && blurSamples > 0 ? toShutter * fade : 0;
    realismStats.blur[i] = bu.uBlurScale.value[i]!;
    res.prev[i]!.copy(vp);
    res.hasPrev[i] = true;
  }
  res.a.scissorTest = false;
  res.a.viewport.set(0, 0, w, h);

  // 2. Post chain.
  let src: Texture = res.a.texture;
  let passes = 1;
  const run = (
    mat: typeof res.grade | typeof res.dof | typeof res.blur,
    out: WebGLRenderTarget | null,
  ) => {
    res.quad.material = mat;
    gl.setRenderTarget(out);
    gl.render(res.post, res.ortho);
    passes += 1;
  };
  if (dof && dofTaps > 0) {
    du.tColor.value = src;
    du.tDepth.value = res.a.depthTexture;
    du.uResolution.value.set(w, h);
    du.uViewCount.value = count;
    du.uMaxCoc.value = LENS.dof[tier].maxCocPx * dpr;
    run(res.dof, res.b);
    src = res.b.texture;
  }
  if (motionBlur && blurSamples > 0) {
    bu.tColor.value = src;
    bu.tDepth.value = res.a.depthTexture;
    bu.uResolution.value.set(w, h);
    bu.uViewCount.value = count;
    bu.uMaxPx.value = SHUTTER.maxPx * dpr;
    const out = src === res.b.texture ? res.c : res.b;
    run(res.blur, out);
    src = out.texture;
  }
  const gu = res.grade.uniforms;
  gu.tColor.value = src;
  gu.uGradeResolution.value.set(w, h);
  gu.uPixelRatio.value = dpr;
  gu.uGrainFrame.value = Math.floor(ctx.elapsed * GRADE.grain.fps);
  const on = grade ? 1 : 0;
  gu.uGrainAmount.value = GRADE.grain.amount * on;
  gu.uLutIntensity.value = realismStats.lutReady ? GRADE.lut.intensity * on : 0;
  gu.uVignette.value[0] = GRADE.vignette.amount * on;
  run(res.grade, null);
  realismStats.passes = passes;
}

export function RealismRenderer({
  views,
  dof = true,
  motionBlur = true,
  grade = true,
}: RealismRendererProps) {
  const tier = useAppStore((s) => s.tier);
  const { gl, scene, camera } = useThree();
  const dofTaps = LENS.dof[tier].taps;
  const blurSamples = SHUTTER.samples[tier];

  const res = useMemo(() => createPipeline(dofTaps, blurSamples), [dofTaps, blurSamples]);

  useEffect(() => keepFrameStats(gl), [gl]);

  useEffect(() => {
    let alive = true;
    loadLut()
      .then((lut) => {
        if (alive) applyLut(res, lut);
      })
      .catch(() => {
        // No LUT: the grade still applies grain and vignette.
      });
    return () => {
      alive = false;
      disposePipeline(res);
    };
  }, [res]);

  useFrame((state, delta) => {
    renderRealismFrame(
      res,
      {
        gl,
        scene,
        camera: camera as PerspectiveCamera,
        views,
        tier,
        dof,
        motionBlur,
        grade,
        dofTaps,
        blurSamples,
        elapsed: state.clock.elapsedTime,
      },
      delta,
    );
  }, RENDER_PRIORITY);

  return null;
}
