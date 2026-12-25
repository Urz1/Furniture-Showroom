/**
 * Radiance .hdr (RGBE) read / write / downsample, and diffuse irradiance as 9 spherical-harmonic
 * coefficients. Used to ship a small copy of a real HDRI for the realism lab and to light baked
 * splats with the very same environment the meshes see.
 */

export interface HdrImage {
  width: number;
  height: number;
  /** Linear RGB, row-major, top row first. */
  data: Float32Array;
}

function rgbeToFloat(r: number, g: number, b: number, e: number, out: Float32Array, o: number) {
  if (e === 0) {
    out[o] = out[o + 1] = out[o + 2] = 0;
    return;
  }
  const f = 2 ** (e - 136); // ldexp(1, e - 128 - 8)
  out[o] = (r + 0.5) * f;
  out[o + 1] = (g + 0.5) * f;
  out[o + 2] = (b + 0.5) * f;
}

export function readHdr(buf: Uint8Array): HdrImage {
  let pos = 0;
  const line = () => {
    let s = '';
    while (pos < buf.length && buf[pos] !== 0x0a) s += String.fromCharCode(buf[pos++]!);
    pos++;
    return s;
  };
  const first = line();
  if (!first.startsWith('#?')) throw new Error('not a Radiance HDR file');
  for (let l = line(); l !== ''; l = line()) {
    if (l.startsWith('FORMAT=') && !l.includes('32-bit_rle_rgbe'))
      throw new Error(`unsupported ${l}`);
  }
  const res = /-Y (\d+) \+X (\d+)/.exec(line());
  if (!res) throw new Error('unsupported HDR orientation (need -Y h +X w)');
  const height = Number(res[1]);
  const width = Number(res[2]);
  const data = new Float32Array(width * height * 3);
  const scan = new Uint8Array(width * 4);
  for (let y = 0; y < height; y++) {
    const rle =
      buf[pos] === 2 && buf[pos + 1] === 2 && ((buf[pos + 2]! << 8) | buf[pos + 3]!) === width;
    if (rle && width >= 8 && width < 32768) {
      pos += 4;
      for (let c = 0; c < 4; c++) {
        let x = 0;
        while (x < width) {
          let count = buf[pos++]!;
          if (count > 128) {
            count -= 128;
            const v = buf[pos++]!;
            for (let k = 0; k < count; k++) scan[x++ * 4 + c] = v;
          } else {
            for (let k = 0; k < count; k++) scan[x++ * 4 + c] = buf[pos++]!;
          }
        }
      }
    } else {
      // Flat scanline.
      for (let x = 0; x < width; x++) for (let c = 0; c < 4; c++) scan[x * 4 + c] = buf[pos++]!;
    }
    for (let x = 0; x < width; x++) {
      rgbeToFloat(
        scan[x * 4]!,
        scan[x * 4 + 1]!,
        scan[x * 4 + 2]!,
        scan[x * 4 + 3]!,
        data,
        (y * width + x) * 3,
      );
    }
  }
  return { width, height, data };
}

/** Box-filter downsample by an integer factor (energy preserving: averages radiance). */
export function downsample(img: HdrImage, factor: number): HdrImage {
  const width = Math.floor(img.width / factor);
  const height = Math.floor(img.height / factor);
  const data = new Float32Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) {
          const i = ((y * factor + dy) * img.width + x * factor + dx) * 3;
          r += img.data[i]!;
          g += img.data[i + 1]!;
          b += img.data[i + 2]!;
        }
      }
      const n = factor * factor;
      const o = (y * width + x) * 3;
      data[o] = r / n;
      data[o + 1] = g / n;
      data[o + 2] = b / n;
    }
  }
  return { width, height, data };
}

/** Flat (uncompressed) RGBE file. */
export function writeHdr(img: HdrImage): Uint8Array {
  const header = new TextEncoder().encode(
    `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${img.height} +X ${img.width}\n`,
  );
  const out = new Uint8Array(header.length + img.width * img.height * 4);
  out.set(header);
  let o = header.length;
  for (let i = 0; i < img.width * img.height; i++) {
    const r = img.data[i * 3]!;
    const g = img.data[i * 3 + 1]!;
    const b = img.data[i * 3 + 2]!;
    const m = Math.max(r, g, b);
    if (m < 1e-32) {
      o += 4;
      continue;
    }
    const e = Math.ceil(Math.log2(m) + 1e-9);
    const s = 256 / 2 ** e;
    out[o++] = Math.min(255, Math.floor(r * s));
    out[o++] = Math.min(255, Math.floor(g * s));
    out[o++] = Math.min(255, Math.floor(b * s));
    out[o++] = e + 128;
  }
  return out;
}

/**
 * Direction for an equirectangular pixel centre, in three.js world axes (+Y up). Matches three's
 * equirect mapping: u = 0.5 looks down -Z... with u = atan(dir.z, dir.x) / 2pi + 0.5.
 */
export function equirectDir(u: number, v: number): [number, number, number] {
  const phi = (u - 0.5) * 2 * Math.PI;
  const theta = (0.5 - v) * Math.PI; // +pi/2 at the top
  const c = Math.cos(theta);
  return [c * Math.cos(phi), Math.sin(theta), c * Math.sin(phi)];
}

/** 9 SH coefficients (RGB) of the radiance, for irradiance lookups (Ramamoorthi & Hanrahan). */
export function shProject(img: HdrImage): Float32Array {
  const sh = new Float32Array(27);
  let weightSum = 0;
  for (let y = 0; y < img.height; y++) {
    const v = (y + 0.5) / img.height;
    const theta = (0.5 - v) * Math.PI;
    const w = Math.cos(theta); // solid-angle weight of the row
    for (let x = 0; x < img.width; x++) {
      const [dx, dy, dz] = equirectDir((x + 0.5) / img.width, v);
      const basis = shBasis(dx, dy, dz);
      const i = (y * img.width + x) * 3;
      for (let k = 0; k < 9; k++) {
        for (let c = 0; c < 3; c++)
          sh[k * 3 + c] = sh[k * 3 + c]! + img.data[i + c]! * basis[k]! * w;
      }
      weightSum += w;
    }
  }
  const norm = (4 * Math.PI) / weightSum;
  for (let k = 0; k < 27; k++) sh[k] = sh[k]! * norm;
  return sh;
}

function shBasis(x: number, y: number, z: number): number[] {
  return [
    0.282095,
    0.488603 * y,
    0.488603 * z,
    0.488603 * x,
    1.092548 * x * y,
    1.092548 * y * z,
    0.315392 * (3 * z * z - 1),
    1.092548 * x * z,
    0.546274 * (x * x - y * y),
  ];
}

/** Lambertian band factors (pi, 2pi/3, pi/4) folded with 1/pi: returns irradiance / pi. */
const BAND = [1, 2 / 3, 2 / 3, 2 / 3, 1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 4];

/** Diffuse irradiance / pi for normal n (so albedo * this is outgoing radiance). */
export function shIrradiance(sh: Float32Array, n: readonly number[], out: number[]): number[] {
  const basis = shBasis(n[0]!, n[1]!, n[2]!);
  out[0] = out[1] = out[2] = 0;
  for (let k = 0; k < 9; k++) {
    const f = basis[k]! * BAND[k]!;
    out[0] = out[0]! + sh[k * 3]! * f;
    out[1] = out[1]! + sh[k * 3 + 1]! * f;
    out[2] = out[2]! + sh[k * 3 + 2]! * f;
  }
  out[0] = Math.max(0, out[0]!);
  out[1] = Math.max(0, out[1]!);
  out[2] = Math.max(0, out[2]!);
  return out;
}
