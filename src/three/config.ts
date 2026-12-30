import type { Vector3Tuple } from 'three';

/** Stage 0 canvas defaults. The camera rig in src/story takes over from Stage 1. */
export const CANVAS_CONFIG = {
  /** Initial camera before the story camera rig exists. */
  camera: { position: [0, 1.6, 5] as Vector3Tuple, fov: 40, near: 0.1, far: 500 },
  /** Clear colour, matches --poster-bottom so the fade from poster is seamless. */
  clearColor: '#0e1615',
} as const;

/** Query parameter that enables the leva debug panel. */
export const DEBUG_QUERY_PARAM = 'debug';

/** Streaming assets to the GPU without hitches (src/three/loaders/uploadQueue.ts). */
export const STREAMING = {
  /** Pixels per strip when a big image texture is streamed to the GPU (uploadQueue.ts): 2048 x
   *  256 copied in 3-6 ms on an integrated GPU, where the whole 2048² image took 20-175 ms. */
  stripPixels: 2048 * 256,
  /** Bytes per step when a texture array (an element clip) is streamed: nine 640 x 360 layers,
   *  about 10 ms on a phone, where a whole clip took 80-150 ms (measured on a Mali-G68). Much
   *  smaller steps kept the queue busy with clips for some 12 s, holding back what came after. */
  arrayStepBytes: 2 * 1024 * 1024,
  /** uploadAsync waits for the queue only if a renderer drained it this recently (s); otherwise
   *  (a page without StoryRenderer) it resolves at once and three uploads on first use. */
  drainerIdleSeconds: 0.5,
  /** A multi-pass frame slower than this (s) skips its upload step (StoryRenderer): the hand-over
   *  frames are the GPU's heaviest, and room lights streaming through them cost 0.1-0.17 s stalls
   *  (measured). Between 60 Hz (0.0167) and 30 Hz (0.033). */
  busyFrameSeconds: 1 / 45,
  /** ...but at most this many such frames in a row: then one step runs anyway. A device slower
   *  than busyFrameSeconds all through a hand-over (a mid-range phone, software GL) otherwise
   *  uploads nothing until it ends, and what the hand-over itself shows (the hero wood's scans)
   *  pops in afterwards. One 3-6 ms strip every fourth slow frame. */
  busyFrameMaxSkips: 3,
  /** The canvas shows (fading over the poster) after this many smooth frames in a row with no
   *  warm-up or upload pending (SettleGate.tsx)... */
  settleFrames: 20,
  /** ...a frame counting as smooth under this many seconds (two frames at 60 Hz)... */
  settleFrameSeconds: 1 / 30,
  /** ...or after this many seconds whatever happens, so a slow device never waits on the poster. */
  settleTimeoutSeconds: 6,
  /** The same on touch screens. A phone holds 30 fps at best, so at the desktop gate (20 frames
   *  under 1/30 s) it rarely passed and waited out the full timeout: five or six seconds on the
   *  poster. Here a 30 fps phone passes in under half a second of calm frames. */
  settleTouch: { frames: 12, frameSeconds: 1 / 20, timeoutSeconds: 3.5 },
  /** Seconds between a world's shader compile and its warm-up render (StoryRenderer warmUp).
   *  Without KHR_parallel_shader_compile nothing can ask whether a shader is ready, so this gives
   *  the driver time to finish in the background (0.5 s was too short for a whole scene: the
   *  render then waited 0.4-1 s; 2 s often came after the scene was already on screen, measured). With the extension the renders wait for readiness. */
  warmRenderDelaySeconds: 1.2,
  /** ...waiting for the upload queue to empty for at most this much longer (s). */
  warmRenderMaxWaitSeconds: 1.5,
  /** Frames between scans for worlds whose meshes or materials changed (a texture bound late, a
   *  piece arriving), which are then warmed again before they show. A scan walks every mounted
   *  world once: well under a millisecond. */
  warmScanFrames: 30,
  /** Seconds to wait for a parsing worker to report it loaded before parsing on the main thread
   *  instead (a worker that fails to load under Next never fires onerror). */
  workerReadySeconds: 5,
} as const;

/**
 * A lost WebGL context (a phone reclaiming GPU memory, the GPU process restarting) leaves a blank
 * canvas that never comes back by itself: the scene "disappears". Experience.tsx brings the poster
 * back at once and builds a fresh canvas after this many seconds (sooner if the browser restores
 * the context first). The story keeps its place: progress lives outside React.
 */
export const CONTEXT_LOSS = { remountSeconds: 1 } as const;

/**
 * Adaptive resolution (src/three/quality/AdaptiveResolution.tsx): every device keeps its frame
 * rate by trading pixels, in small steps with hysteresis, never by dropping frames.
 */
/**
 * Tier governor (src/three/quality/governor.ts): measuring windows of AdaptiveResolution in a
 * row that must be slow at the lowest resolution before the tier steps down. 4 one-second
 * windows: long enough that a heavy moment (an exploded view settling) passes on its own.
 */
export const TIER_GOVERNOR = {
  windows: 4,
} as const;

export const ADAPTIVE_RESOLUTION = {
  /** Frame rate to hold: desktop 60, touch devices 30 (CLAUDE.md quality bar). */
  targetFps: { desktop: 60, touch: 30 },
  /** A frame counts as slow above this share of the target frame time. */
  slowFactor: 1.25,
  /** Seconds per measuring window. */
  windowSeconds: 1,
  /** Step down when more than this share of a window's frames were slow. */
  dropShare: 0.3,
  /** Step up after this many windows in a row with almost no slow frames (below raiseShare). */
  raiseAfterWindows: 4,
  raiseShare: 0.03,
  /** Resolution step (share of the tier's DPR). */
  step: 0.1,
  /** Frames longer than this are not the GPU's fault (tab switch, asset arrival): ignored. */
  ignoreFrameMs: 250,
  /** Seconds after start before measuring (first assets arriving). */
  settleSeconds: 2,
} as const;
