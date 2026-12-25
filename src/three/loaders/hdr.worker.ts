/// <reference lib="webworker" />
/**
 * Parses a Radiance .hdr (RGBE) into half floats off the main thread: on a phone the parse and the
 * half-float conversion took ~170 ms per room light, on the frame the room arrived (measured).
 */
// Must load before three (see workerWindow.ts).
import './workerWindow';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

// Tells the page this worker loaded (a load failure never reaches worker.onerror under Next).
self.postMessage({ ready: true });

self.onmessage = async (event: MessageEvent<{ id: number; url: string }>) => {
  const { id, url } = event.data;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const parsed = new HDRLoader().parse(await res.arrayBuffer());
    // HDRLoader defaults to HalfFloatType: half floats in a Uint16Array (typed loosely upstream).
    const data = parsed.data as unknown as Uint16Array;
    self.postMessage({ id, ok: true, width: parsed.width, height: parsed.height, data }, [
      data.buffer,
    ]);
  } catch {
    self.postMessage({ id, ok: false });
  }
};
