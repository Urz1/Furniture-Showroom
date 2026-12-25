/**
 * Gaussian-splat clouds for scripts/prepare-splat.ts: read / write standard 3DGS .ply, crop,
 * decimate per tier, count .spz files, and bake a test cloud from a textured photogrammetry mesh.
 * The .spz encoding itself is Spark's own (transcodeSpz), so the runtime decoder always agrees.
 */
import { gunzipSync } from 'node:zlib';

/** SH band 0 constant: colour = 0.5 + SH_C0 * f_dc (display sRGB, as splat viewers use it). */
export const SH_C0 = 0.28209479177387814;

export interface SplatCloud {
  count: number;
  /** xyz per splat (m, three.js axes). */
  positions: Float32Array;
  /** log scale (sigma) per axis. */
  scales: Float32Array;
  /** Unit quaternion per splat, (w, x, y, z) as in 3DGS .ply. */
  rotations: Float32Array;
  /** Opacity logit (3DGS .ply convention): alpha = sigmoid(opacity). */
  opacities: Float32Array;
  /** SH DC coefficients (f_dc_0..2). */
  colours: Float32Array;
}

export function emptyCloud(count: number): SplatCloud {
  return {
    count,
    positions: new Float32Array(count * 3),
    scales: new Float32Array(count * 3),
    rotations: new Float32Array(count * 4),
    opacities: new Float32Array(count),
    colours: new Float32Array(count * 3),
  };
}

const TYPE_SIZE: Record<string, number> = {
  char: 1,
  uchar: 1,
  int8: 1,
  uint8: 1,
  short: 2,
  ushort: 2,
  int16: 2,
  uint16: 2,
  int: 4,
  uint: 4,
  int32: 4,
  uint32: 4,
  float: 4,
  float32: 4,
  double: 8,
  float64: 8,
};

function readValue(view: DataView, offset: number, type: string): number {
  switch (type) {
    case 'char':
    case 'int8':
      return view.getInt8(offset);
    case 'uchar':
    case 'uint8':
      return view.getUint8(offset);
    case 'short':
    case 'int16':
      return view.getInt16(offset, true);
    case 'ushort':
    case 'uint16':
      return view.getUint16(offset, true);
    case 'int':
    case 'int32':
      return view.getInt32(offset, true);
    case 'uint':
    case 'uint32':
      return view.getUint32(offset, true);
    case 'double':
    case 'float64':
      return view.getFloat64(offset, true);
    default:
      return view.getFloat32(offset, true);
  }
}

/** Read a binary little-endian 3DGS .ply (x y z, f_dc_*, opacity, scale_*, rot_*). Higher SH
 *  bands are dropped (the site ships SH degree 0: view-dependent colour is not worth the bytes). */
export function readPly(buf: Uint8Array): SplatCloud {
  const end = findHeaderEnd(buf);
  const header = new TextDecoder().decode(buf.subarray(0, end));
  if (!header.includes('format binary_little_endian'))
    throw new Error('only binary_little_endian .ply');
  let count = 0;
  const props: { name: string; type: string; offset: number }[] = [];
  let stride = 0;
  let inVertex = false;
  for (const l of header.split('\n')) {
    const t = l.trim().split(/\s+/);
    if (t[0] === 'element') {
      inVertex = t[1] === 'vertex';
      if (inVertex) count = Number(t[2]);
    } else if (t[0] === 'property' && inVertex) {
      if (t[1] === 'list') throw new Error('list properties in vertex element are not supported');
      props.push({ name: t[2]!, type: t[1]!, offset: stride });
      stride += TYPE_SIZE[t[1]!] ?? 4;
    }
  }
  const need = [
    'x',
    'y',
    'z',
    'f_dc_0',
    'f_dc_1',
    'f_dc_2',
    'opacity',
    'scale_0',
    'scale_1',
    'scale_2',
    'rot_0',
    'rot_1',
    'rot_2',
    'rot_3',
  ];
  const at = Object.fromEntries(props.map((p) => [p.name, p]));
  const missing = need.filter((n) => !at[n]);
  if (missing.length) throw new Error(`not a Gaussian-splat .ply (missing ${missing.join(', ')})`);
  const view = new DataView(buf.buffer, buf.byteOffset + end, count * stride);
  const c = emptyCloud(count);
  const get = (i: number, name: string) =>
    readValue(view, i * stride + at[name]!.offset, at[name]!.type);
  for (let i = 0; i < count; i++) {
    c.positions.set([get(i, 'x'), get(i, 'y'), get(i, 'z')], i * 3);
    c.scales.set([get(i, 'scale_0'), get(i, 'scale_1'), get(i, 'scale_2')], i * 3);
    c.rotations.set([get(i, 'rot_0'), get(i, 'rot_1'), get(i, 'rot_2'), get(i, 'rot_3')], i * 4);
    c.opacities[i] = get(i, 'opacity');
    c.colours.set([get(i, 'f_dc_0'), get(i, 'f_dc_1'), get(i, 'f_dc_2')], i * 3);
  }
  return c;
}

function findHeaderEnd(buf: Uint8Array): number {
  const marker = new TextEncoder().encode('end_header\n');
  outer: for (let i = 0; i < Math.min(buf.length, 1 << 16); i++) {
    for (let k = 0; k < marker.length; k++) if (buf[i + k] !== marker[k]) continue outer;
    return i + marker.length;
  }
  throw new Error('no end_header in .ply');
}

const PLY_PROPS = [
  'x',
  'y',
  'z',
  'f_dc_0',
  'f_dc_1',
  'f_dc_2',
  'opacity',
  'scale_0',
  'scale_1',
  'scale_2',
  'rot_0',
  'rot_1',
  'rot_2',
  'rot_3',
];

export function writePly(c: SplatCloud): Uint8Array {
  const header = new TextEncoder().encode(
    `ply\nformat binary_little_endian 1.0\nelement vertex ${c.count}\n` +
      `${PLY_PROPS.map((p) => `property float ${p}`).join('\n')}\nend_header\n`,
  );
  const body = new Float32Array(c.count * PLY_PROPS.length);
  for (let i = 0; i < c.count; i++) {
    const o = i * PLY_PROPS.length;
    body.set(c.positions.subarray(i * 3, i * 3 + 3), o);
    body.set(c.colours.subarray(i * 3, i * 3 + 3), o + 3);
    body[o + 6] = c.opacities[i]!;
    body.set(c.scales.subarray(i * 3, i * 3 + 3), o + 7);
    body.set(c.rotations.subarray(i * 4, i * 4 + 4), o + 10);
  }
  const out = new Uint8Array(header.length + body.byteLength);
  out.set(header);
  out.set(new Uint8Array(body.buffer), header.length);
  return out;
}

/** Keep the splats whose centre passes `keep`. */
export function filterCloud(c: SplatCloud, keep: (i: number) => boolean): SplatCloud {
  const idx: number[] = [];
  for (let i = 0; i < c.count; i++) if (keep(i)) idx.push(i);
  return pick(c, idx);
}

export function pick(c: SplatCloud, idx: readonly number[]): SplatCloud {
  const out = emptyCloud(idx.length);
  idx.forEach((i, k) => {
    out.positions.set(c.positions.subarray(i * 3, i * 3 + 3), k * 3);
    out.scales.set(c.scales.subarray(i * 3, i * 3 + 3), k * 3);
    out.rotations.set(c.rotations.subarray(i * 4, i * 4 + 4), k * 4);
    out.opacities[k] = c.opacities[i]!;
    out.colours.set(c.colours.subarray(i * 3, i * 3 + 3), k * 3);
  });
  return out;
}

/** Crop to an axis-aligned box (min, max in metres). */
export function cropBox(c: SplatCloud, min: readonly number[], max: readonly number[]): SplatCloud {
  return filterCloud(c, (i) => {
    for (let a = 0; a < 3; a++) {
      const v = c.positions[i * 3 + a]!;
      if (v < min[a]! || v > max[a]!) return false;
    }
    return true;
  });
}

export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
export const logit = (p: number) => Math.log(p / (1 - p));

/**
 * Keep the `target` most visible splats: alpha x projected area (the two largest sigmas), the
 * usual pruning score. The survivors grow by sqrt(count / target) in-plane so coverage holds.
 */
export function decimate(c: SplatCloud, target: number): SplatCloud {
  if (c.count <= target) return c;
  const score = new Float32Array(c.count);
  for (let i = 0; i < c.count; i++) {
    const s = [c.scales[i * 3]!, c.scales[i * 3 + 1]!, c.scales[i * 3 + 2]!].sort((a, b) => b - a);
    score[i] = sigmoid(c.opacities[i]!) * Math.exp(s[0]! + s[1]!);
  }
  const order = [...Array(c.count).keys()].sort((a, b) => score[b]! - score[a]!);
  const out = pick(c, order.slice(0, target));
  const grow = Math.log(Math.sqrt(c.count / target));
  for (let i = 0; i < out.count; i++) {
    // Grow the two in-plane axes (the larger ones); the thin axis stays thin.
    const s = out.scales.subarray(i * 3, i * 3 + 3);
    const thin = s.indexOf(Math.min(s[0]!, s[1]!, s[2]!));
    for (let a = 0; a < 3; a++) if (a !== thin) s[a]! += grow;
  }
  return out;
}

/** Splat count stored in an .spz file header (gzip: magic, version, numPoints). */
export function spzCount(bytes: Uint8Array): number {
  const raw = gunzipSync(bytes);
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (view.getUint32(0, true) !== 0x5053474e) throw new Error('not an .spz file');
  return view.getUint32(8, true);
}

/** Axis-aligned bounds of the splat centres. */
export function bounds(c: SplatCloud): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < c.count; i++) {
    for (let a = 0; a < 3; a++) {
      const v = c.positions[i * 3 + a]!;
      if (v < min[a]!) min[a] = v;
      if (v > max[a]!) max[a] = v;
    }
  }
  return { min, max };
}

/** Rotation matrix columns (t, b, n) -> unit quaternion (w, x, y, z). */
export function basisToQuat(
  t: number[],
  b: number[],
  n: number[],
): [number, number, number, number] {
  const m00 = t[0]!,
    m10 = t[1]!,
    m20 = t[2]!;
  const m01 = b[0]!,
    m11 = b[1]!,
    m21 = b[2]!;
  const m02 = n[0]!,
    m12 = n[1]!,
    m22 = n[2]!;
  const tr = m00 + m11 + m22;
  let w: number, x: number, y: number, z: number;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    w = 0.25 * s;
    x = (m21 - m12) / s;
    y = (m02 - m20) / s;
    z = (m10 - m01) / s;
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / s;
    x = 0.25 * s;
    y = (m01 + m10) / s;
    z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / s;
    x = (m01 + m10) / s;
    y = 0.25 * s;
    z = (m12 + m21) / s;
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / s;
    x = (m02 + m20) / s;
    y = (m12 + m21) / s;
    z = 0.25 * s;
  }
  const l = Math.hypot(w, x, y, z);
  return [w / l, x / l, y / l, z / l];
}
