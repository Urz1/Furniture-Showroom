/**
 * A small shared pool of decode workers (greyDecode.worker.ts) for element clips. Falls back to
 * decoding on the main thread (one frame at a time) where module workers or OffscreenCanvas are
 * missing. Only used in the browser.
 */
import { ELEMENT_CLIP } from './config';

interface Reply {
  id: number;
  ok: boolean;
  unsupported?: boolean;
  data?: Uint8Array;
}

type Pending = {
  resolve: (data: Uint8Array) => void;
  reject: (error: Error) => void;
  url: string;
  width: number;
  height: number;
};

let workers: Worker[] | null = null;
let workersFailed = false;
let nextWorker = 0;
let nextId = 1;
const pending = new Map<number, Pending>();

function startWorkers(): Worker[] | null {
  if (workers || workersFailed) return workers;
  try {
    workers = Array.from({ length: ELEMENT_CLIP.workers }, () => {
      const w = new Worker(new URL('./greyDecode.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (event: MessageEvent<Reply>) => onReply(event.data);
      w.onerror = () => failWorkers();
      return w;
    });
  } catch {
    failWorkers();
  }
  return workers;
}

/** Workers are unusable here: finish every waiting job on the main thread instead. */
function failWorkers(): void {
  workersFailed = true;
  for (const w of workers ?? []) w.terminate();
  workers = null;
  const waiting = [...pending.values()];
  pending.clear();
  for (const p of waiting) decodeOnMain(p.url, p.width, p.height).then(p.resolve, p.reject);
}

function onReply(reply: Reply): void {
  const p = pending.get(reply.id);
  if (!p) return;
  if (reply.unsupported) {
    failWorkers();
    return;
  }
  pending.delete(reply.id);
  if (reply.ok && reply.data) p.resolve(reply.data);
  else p.reject(new Error(`decode failed: ${p.url}`));
}

let mainCanvas: HTMLCanvasElement | null = null;
async function decodeOnMain(url: string, width: number, height: number): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const bitmap = await createImageBitmap(await res.blob(), {
    resizeWidth: width,
    resizeHeight: height,
    resizeQuality: 'medium',
  });
  mainCanvas ??= document.createElement('canvas');
  mainCanvas.width = width;
  mainCanvas.height = height;
  const ctx = mainCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no 2d context');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const out = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = rgba[j]!;
  return out;
}

/** One grey frame as width x height bytes, row 0 at the top. */
export function decodeGrey(url: string, width: number, height: number): Promise<Uint8Array> {
  const pool = startWorkers();
  if (!pool) return decodeOnMain(url, width, height);
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject, url, width, height });
    pool[nextWorker++ % pool.length]!.postMessage({ id, url, width, height });
  });
}
