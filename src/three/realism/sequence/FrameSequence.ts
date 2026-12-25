/**
 * Scroll-scrubbed frame sequence player (Realism.md: captured footage as image sequences, never a
 * scrubbed <video>).
 *
 * - setProgress(p) picks the frame; current() returns the nearest decoded frame (never blocks).
 * - Fetching is progressive (every 8th frame first, see schedule.ts), but frames near the playhead
 *   jump the queue.
 * - Two memory caps per tier (SEQUENCE in config.ts): compressed bytes and decoded bitmaps. The
 *   decoded window keeps frames on both sides of the playhead, so reverse playback is as smooth as
 *   forward.
 * - dispose() aborts fetches and closes every bitmap.
 *
 * DOM-free apart from fetch / createImageBitmap, which can be injected (unit tests).
 */
import { SEQUENCE, type SequenceTierConfig } from './config';
import {
  frameUrl,
  sequenceManifestSchema,
  type SequenceFormat,
  type SequenceManifest,
} from './manifest';
import {
  decodeWindow,
  decodedCapacity,
  evictFarthest,
  frameForProgress,
  nearestAvailable,
  progressiveOrder,
} from './schedule';

export type SequenceTier = keyof SequenceManifest['tiers'];

export interface FrameSequenceIO {
  fetchBlob: (url: string, signal: AbortSignal) => Promise<Blob>;
  decode: (blob: Blob) => Promise<ImageBitmap>;
}

const defaultIO: FrameSequenceIO = {
  fetchBlob: async (url, signal) => {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res.blob();
  },
  decode: (blob) => createImageBitmap(blob),
};

export interface FrameSequenceOptions {
  /** Base URL of the sequence folder (holding manifest.json). */
  base: string;
  tier: SequenceTier;
  /** Override the tier's memory caps / concurrency. */
  config?: Partial<SequenceTierConfig>;
  /** Formats this browser decodes, preferred first (detectFormats()). */
  formats?: readonly SequenceFormat[];
  io?: FrameSequenceIO;
  /** Called whenever a newly decoded frame could change what current() returns. */
  onFrame?: () => void;
}

/** Load a sequence's manifest (validated). */
export async function loadSequenceManifest(base: string, signal?: AbortSignal) {
  const res = await fetch(`${base}/manifest.json`, { signal });
  if (!res.ok) throw new Error(`sequence manifest ${res.status}: ${base}`);
  return sequenceManifestSchema.parse(await res.json());
}

let formatsPromise: Promise<SequenceFormat[]> | null = null;
/** Which of AVIF / WebP this browser decodes (tiny probe images, cached). */
export function detectFormats(): Promise<SequenceFormat[]> {
  formatsPromise ??= (async () => {
    const probes: [SequenceFormat, string][] = [
      [
        'avif',
        'data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A=',
      ],
      ['webp', 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'],
    ];
    const ok: SequenceFormat[] = [];
    for (const [format, uri] of probes) {
      try {
        const blob = await (await fetch(uri)).blob();
        (await createImageBitmap(blob)).close();
        ok.push(format);
      } catch {
        // Not supported: skip.
      }
    }
    return ok;
  })();
  return formatsPromise;
}

export class FrameSequence {
  readonly manifest: SequenceManifest;
  readonly tier: SequenceTier;
  readonly width: number;
  readonly height: number;
  readonly format: SequenceFormat;
  private readonly cfg: SequenceTierConfig;
  private readonly io: FrameSequenceIO;
  private readonly base: string;
  private readonly onFrame?: () => void;
  private readonly abort = new AbortController();
  private readonly order: number[];
  private orderCursor = 0;
  /** Compressed frames (index -> blob) and their sizes, for the encoded cap. */
  private readonly blobs = new Map<number, Blob>();
  private readonly blobBytes = new Map<number, number>();
  private readonly decoded = new Map<number, ImageBitmap>();
  private readonly decodedBytes = new Map<number, number>();
  private readonly fetching = new Set<number>();
  private readonly decoding = new Set<number>();
  private readonly capacity: number;
  private target = 0;
  private direction = 0;
  private shown = -1;
  private disposed = false;
  /** Bound once: current() runs every frame and must not allocate. */
  private readonly hasDecoded = (k: number) => this.decoded.has(k);

  constructor(manifest: SequenceManifest, options: FrameSequenceOptions) {
    this.manifest = manifest;
    this.tier = options.tier;
    this.base = options.base.replace(/\/$/, '');
    this.cfg = { ...SEQUENCE.tiers[options.tier], ...options.config };
    this.io = options.io ?? defaultIO;
    this.onFrame = options.onFrame;
    const t = manifest.tiers[options.tier];
    this.width = t.width;
    this.height = t.height;
    const usable = (options.formats ?? t.formats).filter((f) => t.formats.includes(f));
    this.format = usable[0] ?? t.formats[0]!;
    this.order = progressiveOrder(manifest.frameCount, SEQUENCE.coarseStride);
    this.capacity = decodedCapacity(t.width, t.height, this.cfg.decodedCapMB * 2 ** 20);
    this.pump();
  }

  get frameCount(): number {
    return this.manifest.frameCount;
  }

  /** Index of the frame current() returns (-1 before the first frame is decoded). */
  get shownIndex(): number {
    return this.shown;
  }

  /** Frames fetched (compressed) / decoded right now. */
  get stats() {
    let encoded = 0;
    for (const b of this.blobBytes.values()) encoded += b;
    return {
      fetched: this.blobs.size,
      decoded: this.decoded.size,
      encodedBytes: encoded,
      decodedBytes: this.decoded.size * this.width * this.height * 4,
      capacity: this.capacity,
    };
  }

  /** Move the playhead. Cheap: allocation-free unless the target frame changes. */
  setProgress(progress: number): void {
    this.setFrame(frameForProgress(progress, this.manifest.frameCount));
  }

  setFrame(index: number): void {
    const i = Math.min(this.manifest.frameCount - 1, Math.max(0, Math.round(index)));
    if (i === this.target) return;
    this.direction = Math.sign(i - this.target);
    this.target = i;
    this.pump();
  }

  /** Nearest decoded frame to the playhead (null until the first frame is ready). */
  current(): ImageBitmap | null {
    const i = nearestAvailable(
      this.target,
      this.manifest.frameCount,
      this.hasDecoded,
      this.direction,
    );
    this.shown = i;
    return i < 0 ? null : (this.decoded.get(i) ?? null);
  }

  /** Every frame fetched at least once (fully progressive pass done). */
  get complete(): boolean {
    return this.orderCursor >= this.order.length && this.fetching.size === 0;
  }

  dispose(): void {
    this.disposed = true;
    this.abort.abort();
    for (const bmp of this.decoded.values()) bmp.close();
    this.decoded.clear();
    this.decodedBytes.clear();
    this.blobs.clear();
    this.blobBytes.clear();
  }

  // --- scheduling -------------------------------------------------------------------------

  private window(): number[] {
    // One slot stays free for the frame on screen, which may sit outside the window.
    const size = Math.max(1, this.capacity - 1);
    return decodeWindow(this.target, this.manifest.frameCount, size, this.direction);
  }

  /** Next frame to fetch: the playhead's window first (nearest first), then progressive order. */
  private nextFetch(): number {
    for (const i of this.window()) {
      if (!this.blobs.has(i) && !this.fetching.has(i)) return i;
    }
    // The cursor only moves forward, so a frame evicted under the cap is not fetched again here
    // (only when the playhead's window reaches it): no fetch / evict loop.
    while (this.orderCursor < this.order.length) {
      const i = this.order[this.orderCursor++]!;
      if (!this.blobs.has(i) && !this.fetching.has(i)) return i;
    }
    return -1;
  }

  private pump(): void {
    if (this.disposed) return;
    while (this.fetching.size < this.cfg.fetchConcurrency) {
      const i = this.nextFetch();
      if (i < 0) break;
      this.fetch(i);
    }
    this.pumpDecode();
  }

  private pumpDecode(): void {
    if (this.disposed) return;
    for (const i of this.window()) {
      if (this.decoding.size >= this.cfg.decodeConcurrency) break;
      if (this.decoded.has(i) || this.decoding.has(i)) continue;
      const blob = this.blobs.get(i);
      if (blob) this.decodeFrame(i, blob);
    }
  }

  private fetch(i: number): void {
    this.fetching.add(i);
    const url = frameUrl(this.base, this.manifest, this.tier, i, this.format);
    this.io
      .fetchBlob(url, this.abort.signal)
      .then((blob) => {
        if (this.disposed) return;
        this.blobs.set(i, blob);
        this.blobBytes.set(i, blob.size);
        this.trimEncoded();
      })
      .catch(() => {
        // Network error or abort: leave the frame missing; nearestAvailable covers the gap.
      })
      .finally(() => {
        this.fetching.delete(i);
        this.pump();
      });
  }

  private decodeFrame(i: number, blob: Blob): void {
    this.decoding.add(i);
    this.io
      .decode(blob)
      .then((bmp) => {
        if (this.disposed) {
          bmp.close();
          return;
        }
        this.decoded.set(i, bmp);
        this.decodedBytes.set(i, this.width * this.height * 4);
        this.trimDecoded();
        this.onFrame?.();
      })
      .catch(() => {
        // A corrupt frame: drop its blob so it is fetched again later.
        this.blobs.delete(i);
        this.blobBytes.delete(i);
      })
      .finally(() => {
        this.decoding.delete(i);
        this.pumpDecode();
      });
  }

  /** Coarse keyframes (every coarseStride) are kept while the cap allows: they make any scrub
   *  land near the right frame. Evicted frames are fetched again when the playhead returns. */
  private trimEncoded(): void {
    const cap = this.cfg.encodedCapMB * 2 ** 20;
    const keep = new Set(this.window());
    for (let i = 0; i < this.manifest.frameCount; i += SEQUENCE.coarseStride) keep.add(i);
    let drop = evictFarthest(this.blobBytes, cap, this.target, keep);
    let remaining = 0;
    for (const [i, b] of this.blobBytes) if (!drop.includes(i)) remaining += b;
    if (remaining > cap)
      drop = evictFarthest(this.blobBytes, cap, this.target, new Set(this.window()));
    for (const i of drop) {
      this.blobs.delete(i);
      this.blobBytes.delete(i);
    }
  }

  private trimDecoded(): void {
    const keep = new Set(this.window());
    if (this.shown >= 0) keep.add(this.shown);
    const drop = evictFarthest(
      this.decodedBytes,
      this.capacity * this.width * this.height * 4,
      this.target,
      keep,
    );
    for (const i of drop) {
      this.decoded.get(i)?.close();
      this.decoded.delete(i);
      this.decodedBytes.delete(i);
    }
  }
}
