/**
 * npx tsx scripts/prepare-splat.ts <capture.ply | capture.spz | mesh.gltf> --id <name> [options]
 *
 * Prepares a Gaussian splat for the site (src/three/realism/splat): crop, drop near-invisible
 * splats, decimate to each tier's cap (SPLAT.maxSplats), compress to .spz with Spark's own encoder,
 * write public/splats/<id>/{low,medium,high}.spz + manifest.json, and report counts and sizes.
 *
 *   --crop x0,y0,z0,x1,y1,z1  keep splats whose centre is inside this box (m, after --flip-rdf)
 *   --flip-rdf                input is in RDF axes (OpenCV / most capture apps): turn to three's
 *   --opacity-min A           drop splats with alpha below A (default 0.02)
 *   --scale S                 uniform scale (e.g. to real metres)
 * Mesh input only (bakes a test cloud, see scripts/lib/splatBake.ts):
 *   --count N                 splats to bake (default: the high-tier cap)
 *   --hdri file.hdr           lighting (default assets-src/hdri/misty_pines/misty_pines_4k.hdr)
 *   --exposure E              exposure before AgX (default 1)
 *
 * .spz input is only cropped and re-encoded (no decimation): use the .ply for tiered files.
 * Record each source in assets-src/LICENSES.md (Splats table).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transcodeSpz } from '@sparkjsdev/spark';
import { SPLAT, type SplatTier } from '../src/three/realism/splat/config';
import { downsample, readHdr, shProject } from './lib/hdr';
import {
  bounds,
  cropBox,
  decimate,
  filterCloud,
  readPly,
  sigmoid,
  spzCount,
  writePly,
  type SplatCloud,
} from './lib/splat';
import { bakeSplats, readGltf } from './lib/splatBake';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TIERS: SplatTier[] = ['low', 'medium', 'high'];
/** Bake defaults (mesh input). */
const BAKE = {
  hdri: 'assets-src/hdri/misty_pines/misty_pines_4k.hdr',
  /** SH projection runs on a downsampled copy (irradiance is smooth). */
  hdriDownsample: 16,
  discScale: 1.6,
  thickness: 0.08,
  opacity: 0.94,
  /** See BakeOptions.specular. */
  specular: 0.06,
  seed: 7,
};
/** Spark .spz fixed-point bits for positions (12 = 0.24 mm steps, plenty at room scale). */
const FRACTIONAL_BITS = 12;

interface Args {
  input: string;
  id: string;
  crop?: number[];
  flipRdf: boolean;
  opacityMin: number;
  scale: number;
  count?: number;
  hdri: string;
  exposure: number;
}

function parse(argv: string[]): Args {
  const a: Partial<Args> = {
    flipRdf: false,
    opacityMin: 0.02,
    scale: 1,
    hdri: BAKE.hdri,
    exposure: 1,
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]!;
    const v = () => argv[++i] ?? '';
    if (k === '--id') a.id = v();
    else if (k === '--crop') a.crop = v().split(',').map(Number);
    else if (k === '--flip-rdf') a.flipRdf = true;
    else if (k === '--opacity-min') a.opacityMin = Number(v());
    else if (k === '--scale') a.scale = Number(v());
    else if (k === '--count') a.count = Number(v());
    else if (k === '--hdri') a.hdri = v();
    else if (k === '--exposure') a.exposure = Number(v());
    else if (k.startsWith('--')) throw new Error(`unknown option ${k}`);
    else a.input = k;
  }
  if (!a.input || !a.id)
    throw new Error('usage: tsx scripts/prepare-splat.ts <file> --id <name> [options]');
  if (a.crop && (a.crop.length !== 6 || a.crop.some((n) => !Number.isFinite(n))))
    throw new Error('--crop takes x0,y0,z0,x1,y1,z1');
  return a as Args;
}

/** RDF (x right, y down, z forward) -> three.js (y up, z back): 180 degrees about x. */
function flipRdf(c: SplatCloud): void {
  for (let i = 0; i < c.count; i++) {
    c.positions[i * 3 + 1]! *= -1;
    c.positions[i * 3 + 2]! *= -1;
    const [w, x, y, z] = c.rotations.subarray(i * 4, i * 4 + 4);
    c.rotations.set([-x!, w!, -z!, y!], i * 4);
  }
}

function scaleCloud(c: SplatCloud, s: number): void {
  if (s === 1) return;
  for (let i = 0; i < c.count * 3; i++) {
    c.positions[i]! *= s;
    c.scales[i]! += Math.log(s);
  }
}

async function toSpz(c: SplatCloud): Promise<Uint8Array> {
  const out = await transcodeSpz({
    inputs: [{ fileBytes: writePly(c), pathOrUrl: 'cloud.ply' }],
    maxSh: 0,
    fractionalBits: FRACTIONAL_BITS,
  });
  return out.fileBytes as Uint8Array;
}

async function main(): Promise<void> {
  const a = parse(process.argv.slice(2));
  const input = resolve(a.input);
  const ext = extname(input).toLowerCase();
  const outDir = join(root, 'public', 'splats', a.id);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const tiers = {} as Record<SplatTier, { file: string; count: number; bytes: number }>;
  let box: { min: number[]; max: number[] };
  const baked = ext === '.gltf' || ext === '.glb';

  if (ext === '.spz') {
    const bytes = readFileSync(input);
    const out = await transcodeSpz({
      inputs: [
        {
          fileBytes: bytes,
          pathOrUrl: input,
          transform: {
            scale: a.scale,
            ...(a.flipRdf ? { quaternion: [1, 0, 0, 0] } : {}),
          },
        },
      ],
      maxSh: 0,
      ...(a.crop ? { clipXyz: { min: a.crop.slice(0, 3), max: a.crop.slice(3) } } : {}),
      opacityThreshold: a.opacityMin,
      fractionalBits: FRACTIONAL_BITS,
    });
    const spz = out.fileBytes as Uint8Array;
    const count = spzCount(spz);
    for (const tier of TIERS) {
      if (count > SPLAT.maxSplats[tier])
        console.warn(
          `! ${tier}: ${count} splats is over its cap ${SPLAT.maxSplats[tier]} (use the .ply to decimate)`,
        );
      writeFileSync(join(outDir, `${tier}.spz`), spz);
      tiers[tier] = { file: `${tier}.spz`, count, bytes: spz.length };
    }
    box = a.crop
      ? { min: a.crop.slice(0, 3), max: a.crop.slice(3) }
      : { min: [-1, -1, -1], max: [1, 1, 1] };
  } else {
    let cloud: SplatCloud;
    if (baked) {
      const hdr = downsample(readHdr(readFileSync(resolve(root, a.hdri))), BAKE.hdriDownsample);
      cloud = await bakeSplats(await readGltf(input), {
        count: a.count ?? SPLAT.maxSplats.high,
        sh: shProject(hdr),
        exposure: a.exposure,
        discScale: BAKE.discScale,
        thickness: BAKE.thickness,
        opacity: BAKE.opacity,
        specular: BAKE.specular,
        seed: BAKE.seed,
      });
    } else if (ext === '.ply') {
      cloud = readPly(readFileSync(input));
      if (a.flipRdf) flipRdf(cloud);
    } else {
      throw new Error(`unsupported input ${ext} (.ply, .spz, .gltf, .glb)`);
    }
    scaleCloud(cloud, a.scale);
    if (a.crop) cloud = cropBox(cloud, a.crop.slice(0, 3), a.crop.slice(3));
    cloud = filterCloud(cloud, (i) => sigmoid(cloud.opacities[i]!) >= a.opacityMin);
    box = bounds(cloud);
    for (const tier of TIERS) {
      const tierCloud = decimate(cloud, SPLAT.maxSplats[tier]);
      const spz = await toSpz(tierCloud);
      writeFileSync(join(outDir, `${tier}.spz`), spz);
      tiers[tier] = { file: `${tier}.spz`, count: spzCount(spz), bytes: spz.length };
    }
  }

  const manifest = { id: a.id, tiers, bounds: box, source: relative(root, input), baked };
  writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.table(
    TIERS.map((t) => ({
      tier: t,
      splats: tiers[t].count.toLocaleString('en'),
      cap: SPLAT.maxSplats[t].toLocaleString('en'),
      size: `${(tiers[t].bytes / 2 ** 20).toFixed(2)} MB`,
    })),
  );
  console.log(`${a.id}${baked ? ' (baked from a mesh)' : ''} -> ${relative(root, outDir)}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
