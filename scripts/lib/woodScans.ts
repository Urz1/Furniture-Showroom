/**
 * Real wood scans -> web textures (part of `npm run assets`).
 *
 * Each scan in assets-src/wood/ (see assets-src/LICENSES.md) ships as two AVIF textures per
 * size: colour (sRGB) and data (R, G = tangent-space normal X, Y in GL convention; B =
 * roughness). The data texture is encoded 4:4:4 so chroma subsampling never smears the normal
 * into the roughness. The scan's mean linear colour goes into a manifest, so the shader can tint
 * each scan to the species colour (src/three/materials/woodGrain/scans.ts).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

export interface ScanSource {
  /** Id used by the shader: `end` = end grain, `flat` = flat-sawn long grain. */
  id: 'end' | 'flat';
  dir: string;
  colour: string;
  normal: string;
  roughness: string;
  /** Opacity map (cut-out scans): the mean colour and the edge are measured inside it. */
  mask?: string;
  /** End grain: where the pith is, in image coordinates (0..1, y down), measured by eye. */
  pith?: [number, number];
}

export const SCAN_SOURCES: readonly ScanSource[] = [
  {
    id: 'end',
    dir: 'wood/tree_end_002',
    colour: 'TreeEnd002_4K-JPG_Color.jpg',
    normal: 'TreeEnd002_4K-JPG_NormalGL.jpg',
    roughness: 'TreeEnd002_4K-JPG_Roughness.jpg',
    mask: 'TreeEnd002_4K-JPG_Opacity.jpg',
    // The innermost tight ring, upper middle of the log (it is off-centre, as real logs are).
    pith: [0.43, 0.422],
  },
  {
    id: 'flat',
    dir: 'wood/teak_veneer',
    colour: 'teak_veneer_diff_4k.jpg',
    normal: 'teak_veneer_nor_gl_4k.jpg',
    roughness: 'teak_veneer_rough_4k.jpg',
  },
];

/** Shipped edge sizes (px): the first for medium and high tier, the second for low. */
export const SCAN_SIZES = [2048, 1024] as const;
/** AVIF quality for colour and data textures (data is 4:4:4). */
const QUALITY = { colour: 62, data: 70 } as const;
/** Downscale (px) used to measure mean colour and the cut-out edge. */
const MEASURE_SIZE = 256;

export interface ScanManifestEntry {
  /** Mean colour of the scan, linear RGB (inside the mask, if any). */
  mean: [number, number, number];
  /** End grain: pith in texture coordinates (u right, v up; three flips images on upload). */
  pith?: [number, number];
  /** End grain: shortest pith-to-edge distance of the cut-out, in texture units. */
  minEdge?: number;
}

export type ScanManifest = Record<ScanSource['id'], ScanManifestEntry>;

export const scanFile = (id: string, kind: 'colour' | 'data', size: number) =>
  `${id}-${kind}-${size}.avif`;

/** sRGB (0..1) -> linear. */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Mean linear colour of RGB pixels, counting only pixels whose mask value is above half. */
export function meanLinear(rgb: Uint8Array, mask: Uint8Array | null): [number, number, number] {
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < rgb.length / 3; i++) {
    if (mask && mask[i]! <= 127) continue;
    for (let c = 0; c < 3; c++) sum[c]! += srgbToLinear(rgb[i * 3 + c]! / 255);
    n++;
  }
  return sum.map((s) => s / Math.max(n, 1)) as [number, number, number];
}

/**
 * Shortest distance (in units of the image size) from `centre` (pixels) to where the mask drops
 * below half, over `rays` directions. The scan is only sampled inside this radius.
 */
export function minEdgeDistance(
  mask: Uint8Array,
  size: number,
  centre: [number, number],
  rays = 180,
): number {
  let best = Infinity;
  for (let a = 0; a < rays; a++) {
    const th = (a / rays) * Math.PI * 2;
    let r = 0;
    for (;;) {
      const x = Math.round(centre[0] + Math.cos(th) * r);
      const y = Math.round(centre[1] + Math.sin(th) * r);
      if (x < 0 || y < 0 || x >= size || y >= size || mask[y * size + x]! <= 127) break;
      r++;
    }
    best = Math.min(best, r / size);
  }
  return best;
}

async function raw(file: string, channels: 1 | 3, size: number): Promise<Uint8Array> {
  const img = sharp(file).resize(size, size, { fit: 'fill' }).removeAlpha();
  const out = channels === 1 ? img.greyscale() : img.toColourspace('srgb');
  return new Uint8Array(await out.raw().toBuffer());
}

async function buildOne(src: ScanSource, srcRoot: string, outDir: string) {
  const at = (f: string) => join(srcRoot, src.dir, f);
  for (const size of SCAN_SIZES) {
    await sharp(at(src.colour))
      .resize(size, size)
      .avif({ quality: QUALITY.colour, effort: 4 })
      .toFile(join(outDir, scanFile(src.id, 'colour', size)));
    const [normal, rough] = await Promise.all([
      sharp(at(src.normal)).resize(size, size).removeAlpha().toColourspace('srgb').raw().toBuffer(),
      sharp(at(src.roughness)).resize(size, size).greyscale().raw().toBuffer(),
    ]);
    const data = Buffer.alloc(size * size * 3);
    for (let i = 0; i < size * size; i++) {
      data[i * 3] = normal[i * 3]!;
      data[i * 3 + 1] = normal[i * 3 + 1]!;
      data[i * 3 + 2] = rough[i]!;
    }
    await sharp(data, { raw: { width: size, height: size, channels: 3 } })
      .avif({ quality: QUALITY.data, chromaSubsampling: '4:4:4', effort: 4 })
      .toFile(join(outDir, scanFile(src.id, 'data', size)));
  }

  const mask = src.mask ? await raw(at(src.mask), 1, MEASURE_SIZE) : null;
  const entry: ScanManifestEntry = {
    mean: meanLinear(await raw(at(src.colour), 3, MEASURE_SIZE), mask),
  };
  if (src.pith) {
    entry.pith = [src.pith[0], 1 - src.pith[1]];
    if (mask) {
      const c: [number, number] = [src.pith[0] * MEASURE_SIZE, src.pith[1] * MEASURE_SIZE];
      entry.minEdge = minEdgeDistance(mask, MEASURE_SIZE, c);
    }
  }
  return entry;
}

/** Builds every scan into public/textures/grain/ and writes the manifest. */
export async function buildWoodScans(root: string, manifestPath: string): Promise<ScanManifest> {
  const outDir = join(root, 'public', 'textures', 'grain');
  mkdirSync(outDir, { recursive: true });
  const manifest = {} as ScanManifest;
  for (const src of SCAN_SOURCES) {
    console.log(`wood scan ${src.dir} -> public/textures/grain/${src.id}-*.avif`);
    manifest[src.id] = await buildOne(src, join(root, 'assets-src'), outDir);
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}
