/**
 * loadHDR(url): the same DataTexture HDRLoader makes (half float, linear, flipped), parsed in a
 * worker (hdr.worker.ts). Falls back to HDRLoader on the main thread if the worker fails.
 */
import { DataTexture, HalfFloatType, LinearFilter, LinearSRGBColorSpace, RGBAFormat } from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { STREAMING } from '@/three/config';

interface Reply {
  ready?: boolean;
  id: number;
  ok: boolean;
  width?: number;
  height?: number;
  data?: Uint16Array;
}

let worker: Worker | null = null;
let failed = false;
let readyTimer: ReturnType<typeof setTimeout> | null = null;
let nextId = 1;
const waiting = new Map<number, { resolve: (t: DataTexture) => void; url: string }>();

function fallback(url: string): Promise<DataTexture> {
  return new HDRLoader().loadAsync(url);
}

/** Stops using the worker and parses everything still waiting on the main thread. */
function failWorker(): void {
  failed = true;
  if (readyTimer) clearTimeout(readyTimer);
  readyTimer = null;
  worker?.terminate();
  worker = null;
  for (const w of waiting.values()) void fallback(w.url).then(w.resolve);
  waiting.clear();
}

function getWorker(): Worker | null {
  if (worker || failed) return worker;
  try {
    worker = new Worker(new URL('./hdr.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<Reply>) => {
      const r = event.data;
      if (r.ready) {
        if (readyTimer) clearTimeout(readyTimer);
        readyTimer = null;
        return;
      }
      const w = waiting.get(r.id);
      if (!w) return;
      waiting.delete(r.id);
      if (!r.ok || !r.data || !r.width || !r.height) {
        void fallback(w.url).then(w.resolve);
        return;
      }
      const t = new DataTexture(r.data, r.width, r.height, RGBAFormat, HalfFloatType);
      t.colorSpace = LinearSRGBColorSpace;
      t.minFilter = LinearFilter;
      t.magFilter = LinearFilter;
      t.generateMipmaps = false;
      t.flipY = true;
      t.needsUpdate = true;
      w.resolve(t);
    };
    worker.onerror = failWorker;
    // A worker whose script throws while loading never says so under Next: give it a deadline.
    readyTimer = setTimeout(failWorker, STREAMING.workerReadySeconds * 1000);
  } catch {
    failed = true;
    worker = null;
  }
  return worker;
}

export function loadHDR(url: string): Promise<DataTexture> {
  const w = getWorker();
  if (!w) return fallback(url);
  return new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, { resolve, url });
    w.postMessage({ id, url });
  });
}
