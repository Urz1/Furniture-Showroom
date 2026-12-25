/**
 * Shared steps for photo sets: a 360 photo (HDR) turned, graded, label-softened, tone-mapped
 * through the renderer's AgX curve (display-referred backdrops), and real floor patches
 * reprojected from the photographer's height. Used by build-workshop-set.ts and
 * build-showroom.ts. Conventions as three.js equirect maps: u = atan2(z, x) / 2pi + 0.5
 * (u 0.25 is -z, u 0.5 is +x), v from the top.
 */
import { agx, linearToSrgb } from './agx';
import type { HdrImage } from './hdr';

export type Rect = readonly [number, number, number, number];

export interface Grade {
  /** Stops. */
  exposure: number;
  /** Linear multipliers. */
  tint: readonly [number, number, number];
  /** Saturation kept (1 = as shot). */
  saturation: number;
}

export interface FloorSpec {
  /** Direction (radians, atan2(z, x) in the turned photo) of the patch centre. */
  azimuth: number;
  /** Distance (m) of the patch centre from the photographer's feet. */
  distance: number;
  /** Side (m) and pixels of the square patch. */
  size: number;
  px: number;
}

/** Turns the photo about the vertical axis by a share of a full turn (column shift). */
export function turn(img: HdrImage, share: number): HdrImage {
  const { width, height } = img;
  const shift = Math.round(share * width);
  const data = new Float32Array(img.data.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y * width + ((((x - shift) % width) + width) % width)) * 3;
      const to = (y * width + x) * 3;
      data[to] = img.data[from]!;
      data[to + 1] = img.data[from + 1]!;
      data[to + 2] = img.data[from + 2]!;
    }
  }
  return { width, height, data };
}

/** Exposure, warm tint and saturation, in linear light. */
export function grade(img: HdrImage, s: Grade): HdrImage {
  const k = 2 ** s.exposure;
  const data = new Float32Array(img.data.length);
  for (let i = 0; i < data.length; i += 3) {
    const r = img.data[i]! * k * s.tint[0];
    const g = img.data[i + 1]! * k * s.tint[1];
    const b = img.data[i + 2]! * k * s.tint[2];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    data[i] = l + (r - l) * s.saturation;
    data[i + 1] = l + (g - l) * s.saturation;
    data[i + 2] = l + (b - l) * s.saturation;
  }
  return { width: img.width, height: img.height, data };
}

/** Display-referred 8-bit RGB through the renderer's AgX curve (exposure 1, as the canvas). */
export function toDisplay(img: HdrImage): Buffer {
  const out = Buffer.alloc(img.width * img.height * 3);
  const px = [0, 0, 0];
  for (let i = 0; i < img.width * img.height; i++) {
    px[0] = img.data[i * 3]!;
    px[1] = img.data[i * 3 + 1]!;
    px[2] = img.data[i * 3 + 2]!;
    const d = agx(px);
    out[i * 3] = Math.round(linearToSrgb(d[0]) * 255);
    out[i * 3 + 1] = Math.round(linearToSrgb(d[1]) * 255);
    out[i * 3 + 2] = Math.round(linearToSrgb(d[2]) * 255);
  }
  return out;
}

/** Three separable box passes (about a Gaussian) over an RGB float patch. */
export function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  let a = src.slice();
  let b = new Float32Array(a.length);
  for (let pass = 0; pass < 6; pass++) {
    const horizontal = pass % 2 === 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          let n = 0;
          for (let k = -r; k <= r; k++) {
            const xx = horizontal ? x + k : x;
            const yy = horizontal ? y : y + k;
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            sum += a[(yy * w + xx) * 3 + c]!;
            n++;
          }
          b[(y * w + x) * 3 + c] = sum / n;
        }
    [a, b] = [b, a];
  }
  return a;
}

/** Blurs regions (u0, v0, u1, v1) of the photo with a feathered edge, so no label reads. */
export function soften(img: HdrImage, rects: readonly Rect[], radius: number): HdrImage {
  const { width, height } = img;
  const data = img.data.slice();
  for (const [u0, v0, u1, v1] of rects) {
    const x0 = Math.floor(u0 * width);
    const y0 = Math.floor(v0 * height);
    const w = Math.ceil((u1 - u0) * width);
    const h = Math.ceil((v1 - v0) * height);
    const patch = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 3; c++)
          patch[(y * w + x) * 3 + c] = img.data[((y0 + y) * width + x0 + x) * 3 + c]!;
    const b = boxBlur(patch, w, h, radius);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        // Feathered edge, so no blurred rectangle shows.
        const e = Math.min(x, y, w - 1 - x, h - 1 - y) / (0.2 * Math.min(w, h));
        const m = Math.min(1, e);
        for (let c = 0; c < 3; c++) {
          const o = ((y0 + y) * width + x0 + x) * 3 + c;
          data[o] = data[o]! * (1 - m) + b[(y * w + x) * 3 + c]! * m;
        }
      }
  }
  return { width, height, data };
}

/** Bilinear sample of the equirect photo along a direction (three.js axes, +y up). */
export function sampleDir(img: HdrImage, x: number, y: number, z: number, out: number[]): void {
  const l = Math.hypot(x, y, z);
  const u = Math.atan2(z / l, x / l) / (2 * Math.PI) + 0.5;
  const v = 0.5 - Math.asin(y / l) / Math.PI;
  const fx = u * img.width - 0.5;
  const fy = Math.min(Math.max(v * img.height - 0.5, 0), img.height - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const y1 = Math.min(y0 + 1, img.height - 1);
  out[0] = out[1] = out[2] = 0;
  for (const [xx, yy, w] of [
    [x0, y0, (1 - tx) * (1 - ty)],
    [x0 + 1, y0, tx * (1 - ty)],
    [x0, y1, (1 - tx) * ty],
    [x0 + 1, y1, tx * ty],
  ] as const) {
    const i = (yy * img.width + (((xx % img.width) + img.width) % img.width)) * 3;
    out[0] += img.data[i]! * w;
    out[1] += img.data[i + 1]! * w;
    out[2] += img.data[i + 2]! * w;
  }
}

/**
 * The room's own floor, seen from above: a square of the photo's floor (where it is clear),
 * reprojected from the photographer's height `h` (m) onto the ground. It tiles (mirrored) under
 * the pieces, so the near floor is the real floor, never a projected object.
 */
export function floorPatch(img: HdrImage, f: FloorSpec, h: number): HdrImage {
  const n = f.px;
  const data = new Float32Array(n * n * 3);
  const c = [Math.cos(f.azimuth), Math.sin(f.azimuth)];
  const px = [0, 0, 0];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * f.size;
      const b = (j / (n - 1) - 0.5) * f.size;
      // Radial (a) and sideways (b) offsets from the patch centre, on the floor.
      const x = c[0]! * (f.distance + a) - c[1]! * b;
      const z = c[1]! * (f.distance + a) + c[0]! * b;
      sampleDir(img, x, -h, z, px);
      data.set(px, (j * n + i) * 3);
    }
  }
  return { width: n, height: n, data };
}
