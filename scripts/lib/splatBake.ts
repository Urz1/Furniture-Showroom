/**
 * Bake a Gaussian-splat test cloud from a textured photogrammetry mesh (glTF).
 *
 * Why: no commercial-OK captured splat was available, but the scanned mesh is real
 * photogrammetry (CC0). Each splat is a thin disc on the surface, coloured from the scan's albedo,
 * its ambient occlusion and normal map, lit by the same real HDRI the meshes see (9-term SH
 * irradiance) and passed through the same AgX curve. That is how a capture stores colour: lit,
 * camera-processed, display-referred. It is labelled "baked from photogrammetry" wherever shown.
 */
import { NodeIO, type Document, type Primitive, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { agx, linearToSrgb, srgbToLinear } from './agx';
import { shIrradiance } from './hdr';
import { basisToQuat, emptyCloud, logit, SH_C0, type SplatCloud } from './splat';

export interface BakeOptions {
  count: number;
  /** 9 SH coefficients (RGB) of the lighting HDRI (scripts/lib/hdr.ts shProject). */
  sh: Float32Array;
  /** Exposure before AgX (matches renderer.toneMappingExposure x environmentIntensity). */
  exposure: number;
  /** Disc radius as a share of the mean spacing between samples (overlap so no gaps show). */
  discScale: number;
  /** Disc thickness as a share of its radius. */
  thickness: number;
  /** Splat opacity. */
  opacity: number;
  /** View-averaged reflectance of a rough dielectric (F0 0.04 plus Fresnel at grazing angles):
   *  the grey sheen the mesh gets from its environment specular. Splats store one colour for
   *  every view direction, so it is baked in as an average. */
  specular: number;
  seed: number;
}

interface Raster {
  width: number;
  height: number;
  channels: number;
  data: Uint8Array;
}

async function raster(tex: Texture | null): Promise<Raster | null> {
  const img = tex?.getImage();
  if (!img) return null;
  const { data, info } = await sharp(img).raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, channels: info.channels, data };
}

/** Bilinear sample, 0..1 per channel; uv in glTF convention (v down). Wraps. */
function sample(r: Raster, u: number, v: number, out: number[]): number[] {
  const x = (((u % 1) + 1) % 1) * r.width - 0.5;
  const y = (((v % 1) + 1) % 1) * r.height - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const px = (xx: number, yy: number, c: number) => {
    const xi = ((xx % r.width) + r.width) % r.width;
    const yi = ((yy % r.height) + r.height) % r.height;
    return r.data[(yi * r.width + xi) * r.channels + c]! / 255;
  };
  for (let c = 0; c < 3; c++) {
    const cc = Math.min(c, r.channels - 1);
    out[c] =
      (px(x0, y0, cc) * (1 - fx) + px(x0 + 1, y0, cc) * fx) * (1 - fy) +
      (px(x0, y0 + 1, cc) * (1 - fx) + px(x0 + 1, y0 + 1, cc) * fx) * fy;
  }
  return out;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sub = (a: number[], b: number[]) => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const cross = (a: number[], b: number[]) => [
  a[1]! * b[2]! - a[2]! * b[1]!,
  a[2]! * b[0]! - a[0]! * b[2]!,
  a[0]! * b[1]! - a[1]! * b[0]!,
];
const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const norm = (a: number[]) => {
  const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1;
  return [a[0]! / l, a[1]! / l, a[2]! / l];
};

interface Tri {
  p: number[][];
  n: number[][];
  uv: number[][];
  area: number;
  prim: number;
}

interface PrimTextures {
  albedo: Raster | null;
  arm: Raster | null;
  normal: Raster | null;
}

function transform(m: number[], p: number[], w: number): number[] {
  return [
    m[0]! * p[0]! + m[4]! * p[1]! + m[8]! * p[2]! + m[12]! * w,
    m[1]! * p[0]! + m[5]! * p[1]! + m[9]! * p[2]! + m[13]! * w,
    m[2]! * p[0]! + m[6]! * p[1]! + m[10]! * p[2]! + m[14]! * w,
  ];
}

async function collect(doc: Document) {
  const tris: Tri[] = [];
  const textures: PrimTextures[] = [];
  const prims: Primitive[] = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix() as unknown as number[];
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const nor = prim.getAttribute('NORMAL');
      const uv = prim.getAttribute('TEXCOORD_0');
      if (!pos || !nor || !uv) continue;
      const mat = prim.getMaterial();
      const pi = prims.length;
      prims.push(prim);
      textures.push({
        albedo: await raster(mat?.getBaseColorTexture() ?? null),
        arm: await raster(mat?.getOcclusionTexture() ?? mat?.getMetallicRoughnessTexture() ?? null),
        normal: await raster(mat?.getNormalTexture() ?? null),
      });
      const idx = prim.getIndices();
      const count = idx ? idx.getCount() : pos.getCount();
      const at = (k: number) => (idx ? idx.getScalar(k) : k);
      const tmp: number[] = [];
      for (let k = 0; k + 2 < count; k += 3) {
        const v = [at(k), at(k + 1), at(k + 2)];
        const p = v.map((i) => transform(m, pos.getElement(i, tmp).slice(), 1));
        const n = v.map((i) => norm(transform(m, nor.getElement(i, tmp).slice(), 0)));
        const t = v.map((i) => uv.getElement(i, tmp).slice());
        const area = 0.5 * Math.hypot(...cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!)));
        if (area > 0) tris.push({ p, n, uv: t, area, prim: pi });
      }
    }
  }
  return { tris, textures };
}

export async function readGltf(file: string): Promise<Document> {
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).read(file);
}

export async function bakeSplats(doc: Document, o: BakeOptions): Promise<SplatCloud> {
  const { tris, textures } = await collect(doc);
  if (!tris.length) throw new Error('no textured triangles in the glTF');
  const cdf = new Float64Array(tris.length);
  let total = 0;
  tris.forEach((t, i) => {
    total += t.area;
    cdf[i] = total;
  });
  const rand = mulberry32(o.seed);
  const radius = Math.sqrt(total / o.count / Math.PI) * o.discScale;
  const logR = Math.log(radius);
  const logThin = Math.log(radius * o.thickness);
  const alpha = logit(o.opacity);
  const cloud = emptyCloud(o.count);
  const albedo = [0, 0, 0];
  const arm = [1, 1, 1];
  const nmap = [0.5, 0.5, 1];
  const irr = [0, 0, 0];

  for (let s = 0; s < o.count; s++) {
    // Area-weighted triangle, uniform point inside it.
    const r = rand() * total;
    let lo = 0;
    let hi = tris.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid]! < r) lo = mid + 1;
      else hi = mid;
    }
    const t = tris[lo]!;
    const r1 = Math.sqrt(rand());
    const r2 = rand();
    const w = [1 - r1, r1 * (1 - r2), r1 * r2];
    const lerp = (v: number[][], k: number) =>
      w[0]! * v[0]![k]! + w[1]! * v[1]![k]! + w[2]! * v[2]![k]!;
    const p = [lerp(t.p, 0), lerp(t.p, 1), lerp(t.p, 2)];
    const n = norm([lerp(t.n, 0), lerp(t.n, 1), lerp(t.n, 2)]);
    const u = lerp(t.uv, 0);
    const v = lerp(t.uv, 1);

    // Tangent frame from the triangle's uv derivatives (for the normal map and disc axes).
    const e1 = sub(t.p[1]!, t.p[0]!);
    const e2 = sub(t.p[2]!, t.p[0]!);
    const du1 = t.uv[1]![0]! - t.uv[0]![0]!;
    const dv1 = t.uv[1]![1]! - t.uv[0]![1]!;
    const du2 = t.uv[2]![0]! - t.uv[0]![0]!;
    const dv2 = t.uv[2]![1]! - t.uv[0]![1]!;
    const det = du1 * dv2 - du2 * dv1 || 1e-9;
    let tan = [
      (e1[0]! * dv2 - e2[0]! * dv1) / det,
      (e1[1]! * dv2 - e2[1]! * dv1) / det,
      (e1[2]! * dv2 - e2[2]! * dv1) / det,
    ];
    tan = norm(
      sub(
        tan,
        n.map((c) => c * dot(tan, n)),
      ),
    );
    // glTF uv has v down; three's tangent space has +y along +v up (flip).
    const bit = cross(n, tan);

    const tex = textures[t.prim]!;
    if (tex.albedo) sample(tex.albedo, u, v, albedo);
    else albedo.fill(0.5);
    if (tex.arm) sample(tex.arm, u, v, arm);
    let shade = n;
    if (tex.normal) {
      sample(tex.normal, u, v, nmap);
      const x = nmap[0]! * 2 - 1;
      const y = nmap[1]! * 2 - 1;
      const z = nmap[2]! * 2 - 1;
      shade = norm([
        tan[0]! * x + bit[0]! * y + n[0]! * z,
        tan[1]! * x + bit[1]! * y + n[1]! * z,
        tan[2]! * x + bit[2]! * y + n[2]! * z,
      ]);
    }
    shIrradiance(o.sh, shade, irr);
    const ao = arm[0]!;
    const lit = [0, 1, 2].map((c) => (srgbToLinear(albedo[c]!) + o.specular) * irr[c]! * ao);
    const display = agx(lit, o.exposure).map(linearToSrgb);

    cloud.positions.set(p, s * 3);
    cloud.scales.set([logR, logR, logThin], s * 3);
    cloud.rotations.set(basisToQuat(tan, bit, n), s * 4);
    cloud.opacities[s] = alpha;
    cloud.colours.set(
      display.map((c) => (c - 0.5) / SH_C0),
      s * 3,
    );
  }
  return cloud;
}
