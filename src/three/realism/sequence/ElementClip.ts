/**
 * A looping element clip (dust, sawdust, mist shot on black) held whole on the GPU: one
 * single-channel DataArrayTexture, one layer per frame. Frames are decoded in workers
 * (greyDecoder.ts) in progressive order (every 8th frame first) into the texture's data, and the
 * whole array goes to the GPU once, through the upload queue, after the last frame is in. Playback
 * only picks layers (nearest(i)), so a clip costs nothing per frame however many planes show it.
 *
 * One upload, not one per frame: on a phone GPU (Mali-G68) writing a layer into an array the
 * last frame drew from stalled the page for 0.1-1 s (measured), as the driver copies the whole
 * array first. Until the upload is done nearest() reports nothing, so no plane draws the clip.
 *
 * Clips are shared and reference-counted per id and tier (acquireElementClip); a released clip
 * stays alive for ELEMENT_CLIP.keepAliveSeconds so scrolling back into a scene finds it ready.
 */
import {
  DataArrayTexture,
  LinearFilter,
  RedFormat,
  UnsignedByteType,
  ClampToEdgeWrapping,
} from 'three';
import { uploadAsync } from '@/three/loaders/uploadQueue';
import { ELEMENT_CLIP, SEQUENCE } from './config';
import { loadSequenceManifest } from './FrameSequence';
import { frameUrl, type SequenceManifest } from './manifest';
import { nearestAvailable, progressiveOrder } from './schedule';

export type ClipTier = keyof SequenceManifest['tiers'];

/** Layer size for a clip of `w` x `h` under `maxWidth` (even numbers, aspect kept). */
export function clipLayerSize(w: number, h: number, maxWidth: number): [number, number] {
  const s = Math.min(1, maxWidth / w);
  const even = (v: number) => Math.max(2, Math.round((v * s) / 2) * 2);
  return [even(w), even(h)];
}

export type GreyDecode = (url: string, width: number, height: number) => Promise<Uint8Array>;

export class ElementClip {
  readonly manifest: SequenceManifest;
  readonly width: number;
  readonly height: number;
  readonly texture: DataArrayTexture;
  /** 1 where the layer holds its frame. */
  private readonly ready: Uint8Array;
  private readyCount = 0;
  /** Frames decoded or failed so far; the clip uploads when every frame has been tried. */
  private settled = 0;
  /** The whole array is on the GPU (until then nothing draws it). */
  private uploaded = false;
  private readonly order: number[];
  private cursor = 0;
  private inFlight = 0;
  private disposed = false;
  private readonly isReady = (i: number) => this.ready[i] === 1;

  constructor(
    manifest: SequenceManifest,
    private readonly base: string,
    private readonly tier: ClipTier,
    private readonly decode: GreyDecode,
  ) {
    this.manifest = manifest;
    const t = manifest.tiers[tier];
    [this.width, this.height] = clipLayerSize(t.width, t.height, ELEMENT_CLIP.maxWidth[tier]);
    const n = manifest.frameCount;
    this.ready = new Uint8Array(n);
    const data = new Uint8Array(this.width * this.height * n);
    const tex = new DataArrayTexture(data, this.width, this.height, n);
    tex.format = RedFormat;
    tex.type = UnsignedByteType;
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.wrapS = ClampToEdgeWrapping;
    tex.wrapT = ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.unpackAlignment = 1;
    this.texture = tex;
    this.order = progressiveOrder(n, SEQUENCE.coarseStride);
    this.pump();
  }

  get frameCount(): number {
    return this.manifest.frameCount;
  }

  get fps(): number {
    return this.manifest.fps;
  }

  /** Frames on the GPU (0 until the whole clip has been uploaded). */
  get loaded(): number {
    return this.uploaded ? this.readyCount : 0;
  }

  /** Nearest loaded layer to frame `i` (-1 until the clip is on the GPU). Allocation-free. */
  nearest(i: number): number {
    if (!this.uploaded || this.readyCount === 0) return -1;
    const n = this.manifest.frameCount;
    const k = ((Math.floor(i) % n) + n) % n;
    return nearestAvailable(k, n, this.isReady, 1);
  }

  dispose(): void {
    this.disposed = true;
    this.texture.dispose();
  }

  private pump(): void {
    const max = ELEMENT_CLIP.decodeConcurrency[this.tier];
    while (!this.disposed && this.inFlight < max && this.cursor < this.order.length) {
      this.load(this.order[this.cursor++]!);
    }
  }

  private load(i: number): void {
    this.inFlight++;
    const url = frameUrl(this.base, this.manifest, this.tier, i, 'avif');
    this.decode(url, this.width, this.height)
      .then((bytes) => {
        if (this.disposed) return;
        const layer = this.width * this.height;
        (this.texture.image.data as Uint8Array).set(bytes, i * layer);
        this.ready[i] = 1;
        this.readyCount++;
      })
      .catch(() => {
        // A missing frame: nearest() covers the gap.
      })
      .finally(() => {
        this.inFlight--;
        this.settled++;
        if (this.settled === this.order.length) this.upload();
        else this.pump();
      });
  }

  private upload(): void {
    if (this.disposed || this.readyCount === 0) return;
    this.texture.needsUpdate = true;
    void uploadAsync(this.texture).then(() => {
      if (!this.disposed) this.uploaded = true;
    });
  }
}

interface Entry {
  refs: number;
  clip: Promise<ElementClip>;
  timer: ReturnType<typeof setTimeout> | null;
}
const cache = new Map<string, Entry>();

/**
 * Shared clip for public/sequences/<id> at `tier`. Call the returned release() when done.
 * `decode` is injectable for tests; the default is the worker pool.
 */
export function acquireElementClip(
  id: string,
  tier: ClipTier,
  decode?: GreyDecode,
  base = '/sequences',
): { clip: Promise<ElementClip>; release: () => void } {
  const key = `${base}/${id}@${tier}`;
  let entry = cache.get(key);
  if (!entry) {
    const url = `${base}/${id}`;
    const clip = Promise.all([
      loadSequenceManifest(url),
      decode ? Promise.resolve(decode) : import('./greyDecoder').then((m) => m.decodeGrey),
    ]).then(([manifest, fn]) => new ElementClip(manifest, url, tier, fn));
    entry = { refs: 0, clip, timer: null };
    cache.set(key, entry);
  }
  if (entry.timer) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }
  entry.refs++;
  const e = entry;
  let released = false;
  return {
    clip: e.clip,
    release: () => {
      if (released) return;
      released = true;
      e.refs--;
      if (e.refs > 0) return;
      e.timer = setTimeout(() => {
        if (e.refs > 0) return;
        cache.delete(key);
        void e.clip.then((c) => c.dispose()).catch(() => undefined);
      }, ELEMENT_CLIP.keepAliveSeconds * 1000);
    },
  };
}
