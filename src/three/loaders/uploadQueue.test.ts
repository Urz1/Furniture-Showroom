import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DataArrayTexture,
  LinearFilter,
  RedFormat,
  SRGBColorSpace,
  Texture,
  type WebGLRenderer,
} from 'three';
import { STREAMING } from '@/three/config';

// Node has no ImageBitmap: a stand-in the queue recognises as a plain image.
class FakeBitmap {
  constructor(
    public width: number,
    public height: number,
  ) {}
}
vi.stubGlobal('ImageBitmap', FakeBitmap);

const {
  drainGpuWork,
  drainUploads,
  queueGpuWork,
  uploadAsync,
  uploadFirst,
  uploadsPending,
  uploadsQueued,
} = await import('./uploadQueue');

/** A renderer that records what the queue asks of it. */
function fakeRenderer() {
  const props = new Map<object, Record<string, unknown>>();
  const calls = { init: 0, strips: [] as number[], mips: 0, layers: [] as number[][] };
  const ctx = {
    TEXTURE_2D: 1,
    UNPACK_FLIP_Y_WEBGL: 2,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 3,
    UNPACK_ALIGNMENT: 4,
    UNPACK_COLORSPACE_CONVERSION_WEBGL: 5,
    UNPACK_SKIP_ROWS: 6,
    NONE: 0,
    RGBA: 7,
    UNSIGNED_BYTE: 8,
    pixelStorei: () => {},
    texSubImage2D: (_t: number, _l: number, _x: number, _y: number, _w: number, rows: number) =>
      calls.strips.push(rows),
    generateMipmap: () => calls.mips++,
    TEXTURE_2D_ARRAY: 9,
    RED: 10,
    texSubImage3D: (...a: number[]) => calls.layers.push([a[4]!, a[7]!, a[11]!]),
  };
  const getProps = (o: object): Record<string, unknown> => {
    if (!props.has(o)) props.set(o, {});
    return props.get(o)!;
  };
  const gl = {
    capabilities: { isWebGL2: true, maxTextureSize: 16384 },
    properties: { get: getProps },
    initTexture: (t: Texture) => {
      calls.init++;
      const p = getProps(t);
      p.__webglTexture = {};
      p.__version = t.version;
    },
    getContext: () => ctx,
    state: { bindTexture: () => {} },
  } as unknown as WebGLRenderer;
  return { gl, calls };
}

function bitmapTexture(width: number, height: number): Texture {
  const t = new Texture(new FakeBitmap(width, height) as unknown as ImageBitmap);
  t.colorSpace = SRGBColorSpace;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

/** Runs frames until the queue is empty (bounded). */
function drainAll(gl: WebGLRenderer, max = 1000): number {
  let frames = 0;
  while (uploadsPending() && frames < max) {
    if (!drainGpuWork()) drainUploads(gl);
    frames++;
  }
  return frames;
}

afterEach(() => {
  expect(uploadsQueued()).toBe(0);
});

describe('uploadQueue', () => {
  it('streams a big image in strips, then builds its mipmaps', async () => {
    const { gl, calls } = fakeRenderer();
    drainUploads(gl); // a renderer is draining
    const t = bitmapTexture(2048, 2048);
    const done = uploadAsync(t);
    drainAll(gl);
    await done;
    const rows = Math.floor(STREAMING.stripPixels / 2048);
    expect(calls.init).toBe(1); // allocation only, through three
    expect(calls.strips.length).toBe(Math.ceil(2048 / rows));
    expect(calls.strips.reduce((a, b) => a + b, 0)).toBe(2048);
    expect(calls.mips).toBe(1);
  });

  it('uploads small or unmipped images whole, and skips mipmaps when filtering has none', async () => {
    const { gl, calls } = fakeRenderer();
    drainUploads(gl);
    const small = bitmapTexture(256, 256);
    const flat = bitmapTexture(4096, 2048);
    flat.minFilter = LinearFilter;
    flat.generateMipmaps = false;
    const done = uploadAsync(small, flat);
    drainAll(gl);
    await done;
    expect(calls.init).toBe(2);
    expect(calls.mips).toBe(0);
    expect(calls.strips.reduce((a, b) => a + b, 0)).toBe(2048); // only the big one streamed
  });

  it('streams a texture array a few layers per frame', async () => {
    const { gl, calls } = fakeRenderer();
    drainUploads(gl);
    const [w, h, depth] = [256, 256, 120];
    const t = new DataArrayTexture(new Uint8Array(w * h * depth), w, h, depth);
    t.format = RedFormat;
    t.needsUpdate = true;
    const done = uploadAsync(t);
    drainAll(gl);
    await done;
    const per = Math.floor(STREAMING.arrayStepBytes / (w * h));
    expect(calls.init).toBe(1); // allocation only
    expect(calls.layers.length).toBe(Math.ceil(depth / per));
    // [first layer, layer count, data offset] per step: every layer once, in order.
    expect(calls.layers[1]).toEqual([per, per, per * w * h]);
    expect(calls.layers.reduce((a, l) => a + l[1]!, 0)).toBe(depth);
  });

  it('resolves for a texture disposed mid-stream and stops streaming it', async () => {
    const { gl, calls } = fakeRenderer();
    drainUploads(gl);
    const t = bitmapTexture(2048, 2048);
    const done = uploadAsync(t);
    drainUploads(gl); // start
    drainUploads(gl); // one strip
    t.dispose();
    await done;
    drainAll(gl);
    expect(calls.strips.length).toBe(1);
  });

  it('puts uploadFirst textures ahead of the queue, in their own order', async () => {
    const { gl } = fakeRenderer();
    drainUploads(gl);
    const order: string[] = [];
    const [a, b, c, d] = [0, 1, 2, 3].map(() => bitmapTexture(256, 256)) as [
      Texture,
      Texture,
      Texture,
      Texture,
    ];
    const later = uploadAsync(a, b).then(() => order.push('later'));
    const first = uploadFirst(c, d, b).then(() => order.push('first'));
    drainUploads(gl); // c
    drainUploads(gl); // d
    drainUploads(gl); // b (moved up, not queued twice)
    await first;
    expect(order).toEqual(['first']);
    expect(uploadsQueued()).toBe(1); // a
    drainAll(gl);
    await later;
    expect(order).toEqual(['first', 'later']);
  });

  it('resolves at once when no renderer drains the queue', async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    vi.advanceTimersByTime(STREAMING.drainerIdleSeconds * 1000 * 4);
    const t = bitmapTexture(2048, 2048);
    await uploadAsync(t);
    expect(uploadsQueued()).toBe(0);
    vi.useRealTimers();
  });

  it('runs GPU jobs one per frame ahead of uploads, and cancels on request', () => {
    const { gl } = fakeRenderer();
    const ran: number[] = [];
    queueGpuWork(() => ran.push(1));
    const cancel = queueGpuWork(() => ran.push(2));
    queueGpuWork(() => ran.push(3));
    cancel();
    expect(drainGpuWork()).toBe(true);
    expect(ran).toEqual([1]);
    drainAll(gl);
    expect(ran).toEqual([1, 3]);
  });
});
