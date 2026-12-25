/**
 * npx tsx scripts/build-realism-lab.ts
 *
 * Builds the assets of /lab/realism that are not sequences or splats (those have their own
 * scripts, run below if their output is missing):
 *   assets-src/hdri/misty_pines/misty_pines_4k.hdr  ->  public/hdri/lab/misty_pines_1k.hdr
 *   assets-src/scans/tree_stump_01/*.gltf          ->  public/models/lab/tree_stump_01.glb
 *     (Meshopt geometry, WebP textures at 2048: KTX-Software is not needed for the lab)
 * The baked test splat (scripts/prepare-splat.ts) is lit by the same HDRI, so the three panels
 * share one light as well as one grade.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { downsample, readHdr, writeHdr } from './lib/hdr';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LAB_ASSETS = {
  hdri: {
    src: 'assets-src/hdri/misty_pines/misty_pines_4k.hdr',
    out: 'public/hdri/lab/misty_pines_1k.hdr',
    /** 4096 -> 1024 wide: plenty for reflections and diffuse light. */
    factor: 4,
  },
  stump: {
    src: 'assets-src/scans/tree_stump_01/tree_stump_01_2k.gltf',
    out: 'public/models/lab/tree_stump_01.glb',
    textureSize: 2048,
    webpQuality: 82,
  },
  sequences: [
    {
      id: 'wood-closeup',
      args: [
        'assets-src/footage/wood_closeup_7830752/7830752-hd_1920_1080_30fps.mp4',
        '--start',
        '2',
        '--duration',
        '6',
        '--fps',
        '24',
      ],
    },
    {
      id: 'dust-falling',
      args: [
        'assets-src/elements/dust_falling_9665237/9665237-hd_1920_1080_25fps.mp4',
        '--start',
        '4',
        '--duration',
        '6',
        '--grey',
        '--widths',
        '640,960,1280',
      ],
    },
  ],
  splat: { id: 'tree_stump_01', args: ['assets-src/scans/tree_stump_01/tree_stump_01_2k.gltf'] },
} as const;

const kb = (file: string) => `${(statSync(file).size / 1024).toFixed(0)} KB`;

async function main(): Promise<void> {
  const h = LAB_ASSETS.hdri;
  const hdrOut = join(root, h.out);
  mkdirSync(dirname(hdrOut), { recursive: true });
  writeFileSync(hdrOut, writeHdr(downsample(readHdr(readFileSync(join(root, h.src))), h.factor)));
  console.log(`hdri   ${h.src} -> ${h.out} (${kb(hdrOut)})`);

  const s = LAB_ASSETS.stump;
  await MeshoptEncoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(join(root, s.src));
  await doc.transform(
    dedup(),
    prune(),
    weld(),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [s.textureSize, s.textureSize],
      quality: s.webpQuality,
    }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const glbOut = join(root, s.out);
  mkdirSync(dirname(glbOut), { recursive: true });
  await io.write(glbOut, doc);
  console.log(`mesh   ${s.src} -> ${s.out} (${kb(glbOut)})`);

  // --assets-only: skip the (slow) sequence encodes and the splat bake.
  if (process.argv.includes('--assets-only')) return;
  const tsx = join(root, 'node_modules', '.bin', 'tsx');
  for (const seq of LAB_ASSETS.sequences) {
    if (existsSync(join(root, 'public', 'sequences', seq.id, 'manifest.json'))) continue;
    execFileSync(tsx, ['scripts/encode-sequence.ts', ...seq.args, '--id', seq.id], {
      cwd: root,
      stdio: 'inherit',
    });
  }
  const sp = LAB_ASSETS.splat;
  if (!existsSync(join(root, 'public', 'splats', sp.id, 'manifest.json'))) {
    execFileSync(tsx, ['scripts/prepare-splat.ts', ...sp.args, '--id', sp.id], {
      cwd: root,
      stdio: 'inherit',
    });
  }
  console.log(`\nlab assets ready (${relative(root, join(root, 'public'))}).`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
