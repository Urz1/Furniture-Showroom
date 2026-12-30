/**
 * Textures waiting to go to the GPU ahead of their first use. Scenes mount a chapter early, so
 * uploading as soon as a texture is ready (StoryRenderer drains this, one step per frame) keeps the
 * copy off the frame where the texture first shows. Queue a texture only once its colour space,
 * filters and wrap are final: the upload fixes its format.
 *
 * Big image textures are streamed: one full 2048² copy blocked a frame for 20-175 ms on an
 * integrated GPU whatever the format (measured), so three allocates the texture without copying
 * (Source.dataReady = false) and the image goes up in strips of STREAMING.stripPixels, one strip
 * per frame (3-6 ms each), with the mipmaps built after the last strip. A texture three draws
 * before its turn comes is simply uploaded whole by three, as before.
 *
 * Texture arrays (the element clips' frames) stream the same way, a few layers per frame
 * (STREAMING.arrayStepBytes): one whole 640 x 360 x 150 clip blocked a phone for 80-150 ms.
 */
import {
  RedFormat,
  type DataArrayTexture,
  LinearSRGBColorSpace,
  LinearFilter,
  NearestFilter,
  NoColorSpace,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { STREAMING } from '@/three/config';

const queue: Texture[] = [];
/** When drainUploads last ran (ms, performance.now). */
let lastDrain = -Infinity;
/** Waiting on a texture's upload (uploadAsync). */
const waiters = new Map<Texture, (() => void)[]>();

/** Marks a texture done: off the queue's books, and anyone waiting on it told. */
function finish(t: Texture): void {
  t.removeEventListener('dispose', onDispose);
  const w = waiters.get(t);
  if (!w) return;
  waiters.delete(t);
  for (const resolve of w) resolve();
}

/** The texture being streamed in strips, and where it has got to. */
interface Stream {
  texture: Texture;
  image: TexImageSource & { width: number; height: number };
  y: number;
  rows: number;
}
let active: Stream | null = null;

/** A texture array being streamed a few layers at a time. */
interface LayerStream {
  texture: DataArrayTexture;
  z: number;
  layers: number;
}
let activeLayers: LayerStream | null = null;

function onDispose(this: Texture): void {
  const i = queue.indexOf(this);
  if (i >= 0) queue.splice(i, 1);
  // three deletes the GL texture and the loader closes the bitmap: stop streaming it.
  if (active?.texture === this) active = null;
  if (activeLayers?.texture === this) activeLayers = null;
  finish(this);
}

function enqueue(textures: Texture[], first: boolean): void {
  // Front of the queue keeps the given order (the first texture goes up first).
  const fresh = textures.filter((t) => active?.texture !== t && activeLayers?.texture !== t);
  for (const t of first ? [...fresh].reverse() : fresh) {
    const i = queue.indexOf(t);
    if (i >= 0) {
      if (!first) continue;
      queue.splice(i, 1);
    } else t.addEventListener('dispose', onDispose);
    if (first) queue.unshift(t);
    else queue.push(t);
  }
}

export function queueUpload(...textures: Texture[]): void {
  enqueue(textures, false);
}

/**
 * Queues textures and resolves once they are on the GPU (or disposed). Bind a texture to a
 * material that is already drawing only after this: three would otherwise upload it whole, at
 * once, on the next frame.
 */
export function uploadAsync(...textures: Texture[]): Promise<void> {
  return upload(textures, false);
}

/**
 * uploadAsync for what the hero object needs now (the wood scans): ahead of everything queued,
 * which mostly belongs to worlds further along the story.
 */
export function uploadFirst(...textures: Texture[]): Promise<void> {
  return upload(textures, true);
}

function upload(textures: Texture[], first: boolean): Promise<void> {
  // No renderer draining the queue (a lab page, a canvas without StoryRenderer): three uploads on
  // first use, as it always did.
  if (performance.now() - lastDrain > STREAMING.drainerIdleSeconds * 1000) return Promise.resolve();
  enqueue(textures, first);
  return Promise.all(
    textures.map(
      (t) =>
        new Promise<void>((resolve) => {
          const w = waiters.get(t);
          if (w) w.push(resolve);
          else waiters.set(t, [resolve]);
        }),
    ),
  ).then(() => undefined);
}

/** Queued textures (the streaming one included) and GPU jobs. */
export function uploadsQueued(): number {
  return queue.length + (active ? 1 : 0) + (activeLayers ? 1 : 0) + jobs.length;
}

/** Textures or GPU jobs still waiting (the warm-up render waits for none). */
export function uploadsPending(): boolean {
  return queue.length > 0 || active !== null || activeLayers !== null || jobs.length > 0;
}

type Sized = { width: number; height: number };

/** Whether a texture can go up in strips: a plain 8-bit RGBA image, unflipped, big enough. */
function streamable(gl: WebGLRenderer, t: Texture): boolean {
  const image = t.image as Partial<Sized> | null;
  if (!image || !image.width || !image.height) return false;
  const plainImage =
    (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) ||
    (typeof HTMLImageElement !== 'undefined' && image instanceof HTMLImageElement) ||
    (typeof HTMLCanvasElement !== 'undefined' && image instanceof HTMLCanvasElement);
  const t2 = t as Texture & {
    isDataTexture?: boolean;
    isCompressedTexture?: boolean;
    isCubeTexture?: boolean;
    isVideoTexture?: boolean;
  };
  return (
    plainImage &&
    gl.capabilities.isWebGL2 !== false &&
    !t2.isDataTexture &&
    !t2.isCompressedTexture &&
    !t2.isCubeTexture &&
    !t2.isVideoTexture &&
    !t.flipY &&
    t.mipmaps.length === 0 &&
    t.format === RGBAFormat &&
    t.type === UnsignedByteType &&
    // Rec. 709 primaries, so three would upload with no colour-space conversion either.
    (t.colorSpace === SRGBColorSpace ||
      t.colorSpace === LinearSRGBColorSpace ||
      t.colorSpace === NoColorSpace) &&
    image.width * image.height > STREAMING.stripPixels &&
    Math.max(image.width, image.height) <= gl.capabilities.maxTextureSize
  );
}

/** Whether a texture array can go up a few layers at a time: 8-bit single channel data. */
function streamableLayers(gl: WebGLRenderer, t: Texture): t is DataArrayTexture {
  const a = t as DataArrayTexture;
  return (
    a.isDataArrayTexture === true &&
    gl.capabilities.isWebGL2 !== false &&
    a.image.data instanceof Uint8Array &&
    a.format === RedFormat &&
    a.type === UnsignedByteType &&
    a.mipmaps.length === 0 &&
    !a.generateMipmaps &&
    a.image.width * a.image.height * a.image.depth > STREAMING.arrayStepBytes
  );
}

function startLayers(gl: WebGLRenderer, t: DataArrayTexture): void {
  t.source.dataReady = false;
  gl.initTexture(t);
  t.source.dataReady = true;
  const layer = t.image.width * t.image.height;
  activeLayers = {
    texture: t,
    z: 0,
    layers: Math.max(1, Math.floor(STREAMING.arrayStepBytes / layer)),
  };
}

function stepLayers(gl: WebGLRenderer, s: LayerStream): void {
  const tex = glTexture(gl, s.texture);
  const { width, height, depth, data } = s.texture.image;
  if (!tex || s.z >= depth) {
    activeLayers = null;
    finish(s.texture);
    return;
  }
  const ctx = gl.getContext() as WebGL2RenderingContext;
  gl.state.bindTexture(ctx.TEXTURE_2D_ARRAY, tex);
  const n = Math.min(s.layers, depth - s.z);
  ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, false);
  ctx.pixelStorei(ctx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  ctx.pixelStorei(ctx.UNPACK_ALIGNMENT, 1);
  ctx.texSubImage3D(
    ctx.TEXTURE_2D_ARRAY,
    0,
    0,
    0,
    s.z,
    width,
    height,
    n,
    ctx.RED,
    ctx.UNSIGNED_BYTE,
    data as Uint8Array,
    s.z * width * height,
  );
  ctx.pixelStorei(ctx.UNPACK_ALIGNMENT, s.texture.unpackAlignment);
  s.z += n;
  if (s.z >= depth) {
    activeLayers = null;
    finish(s.texture);
  }
}

/** Already on the GPU (three drew it before its turn came). */
function uploaded(gl: WebGLRenderer, t: Texture): boolean {
  return (gl.properties.get(t) as { __version?: number }).__version === t.version;
}

function glTexture(gl: WebGLRenderer, t: Texture): WebGLTexture | undefined {
  return (gl.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture;
}

/** Allocates the texture through three (sampler, storage, bookkeeping) without its pixels. */
function startStream(gl: WebGLRenderer, t: Texture): void {
  t.source.dataReady = false;
  gl.initTexture(t);
  t.source.dataReady = true;
  const image = t.image as Stream['image'];
  const rows = Math.max(1, Math.floor(STREAMING.stripPixels / image.width));
  active = { texture: t, image, y: 0, rows };
}

/** Copies the next strip; after the last one builds the mipmaps and finishes. */
function stepStream(gl: WebGLRenderer, s: Stream): void {
  const tex = glTexture(gl, s.texture);
  if (!tex) {
    active = null;
    finish(s.texture);
    return;
  }
  const ctx = gl.getContext() as WebGL2RenderingContext;
  gl.state.bindTexture(ctx.TEXTURE_2D, tex);
  if (s.y < s.image.height) {
    const rows = Math.min(s.rows, s.image.height - s.y);
    ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, false);
    ctx.pixelStorei(ctx.UNPACK_PREMULTIPLY_ALPHA_WEBGL, s.texture.premultiplyAlpha);
    ctx.pixelStorei(ctx.UNPACK_ALIGNMENT, s.texture.unpackAlignment);
    ctx.pixelStorei(ctx.UNPACK_COLORSPACE_CONVERSION_WEBGL, ctx.NONE);
    ctx.pixelStorei(ctx.UNPACK_SKIP_ROWS, s.y);
    ctx.texSubImage2D(
      ctx.TEXTURE_2D,
      0,
      0,
      s.y,
      s.image.width,
      rows,
      ctx.RGBA,
      ctx.UNSIGNED_BYTE,
      s.image,
    );
    ctx.pixelStorei(ctx.UNPACK_SKIP_ROWS, 0);
    s.y += rows;
    return;
  }
  const t = s.texture;
  const mipmapped =
    t.generateMipmaps && t.minFilter !== NearestFilter && t.minFilter !== LinearFilter;
  if (mipmapped) ctx.generateMipmap(ctx.TEXTURE_2D);
  active = null;
  finish(t);
}

/** One step of upload work: a strip of the streaming texture, or the next queued texture. Call
 *  once per frame, before rendering. */
export function drainUploads(gl: WebGLRenderer): void {
  lastDrain = performance.now();
  if (active) {
    stepStream(gl, active);
    return;
  }
  if (activeLayers) {
    stepLayers(gl, activeLayers);
    return;
  }
  const t = queue.shift();
  if (!t) return;
  if (uploaded(gl, t)) {
    finish(t);
    return;
  }
  if (streamable(gl, t)) {
    startStream(gl, t);
    return;
  }
  if (streamableLayers(gl, t)) {
    startLayers(gl, t);
    return;
  }
  gl.initTexture(t);
  finish(t);
}

/**
 * Heavy one-off GPU jobs (PMREM from an HDR, building a room's light), run one per frame in the
 * order queued, so four rooms arriving together cost four short frames, not one long one.
 */
const jobs: (() => void)[] = [];

export function queueGpuWork(job: () => void): () => void {
  jobs.push(job);
  return () => {
    const i = jobs.indexOf(job);
    if (i >= 0) jobs.splice(i, 1);
  };
}

/** Runs the next queued job, if any. Returns true when one ran (skip uploads that frame). */
export function drainGpuWork(): boolean {
  const job = jobs.shift();
  if (!job) return false;
  job();
  return true;
}
