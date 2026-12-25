/// <reference lib="webworker" />
/**
 * Decodes one element frame (AVIF/WebP, grey) to a single-channel Uint8Array of `width` x `height`,
 * row 0 at the top. Runs in a worker so the main thread never pays for the decode or the readback.
 * Replies { id, ok: false, unsupported: true } where OffscreenCanvas is missing (old Safari): the
 * caller then decodes on the main thread instead.
 */
interface Job {
  id: number;
  url: string;
  width: number;
  height: number;
}

let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;

self.onmessage = async (event: MessageEvent<Job>) => {
  const { id, url, width, height } = event.data;
  if (typeof OffscreenCanvas === 'undefined') {
    self.postMessage({ id, ok: false, unsupported: true });
    return;
  }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const bitmap = await createImageBitmap(await res.blob(), {
      resizeWidth: width,
      resizeHeight: height,
      resizeQuality: 'medium',
    });
    if (!canvas || canvas.width !== width || canvas.height !== height) {
      canvas = new OffscreenCanvas(width, height);
      ctx = canvas.getContext('2d', { willReadFrequently: true });
    }
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const out = new Uint8Array(width * height);
    for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = rgba[j]!;
    self.postMessage({ id, ok: true, data: out }, [out.buffer]);
  } catch {
    self.postMessage({ id, ok: false });
  }
};
