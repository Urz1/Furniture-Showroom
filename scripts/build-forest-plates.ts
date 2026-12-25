/**
 * npx tsx scripts/build-forest-plates.ts [--stills-only]
 *
 * Builds the real images of the forest and the dive (Realism.md: captured first):
 *   - the forest walk (Pexels 6487246) as a scroll-scrubbed sequence, public/sequences/forest-walk/
 *   - its last frame as a large still per tier, for the slow push-in on the hero trunk
 *   - two smoke plates shot on black (mist banks and wisps), public/sequences/smoke-*
 *   - the cut-end, macro and flat-board photos as textures per tier, public/textures/forest/
 *   - their mean colours (linear), so the shader can tint all three to one species colour
 * Sources and licences: assets-src/LICENSES.md. Sizes and budgets: `npm run assets`.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { findFfmpeg } from './lib/sequence';
import { srgbToLinear } from './lib/agx';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const FOREST_PLATES = {
  walk: {
    src: 'assets-src/footage/forest_walk_6487246/6487246-uhd_3840_2160_24fps.mp4',
    id: 'forest-walk',
    /**
     * 25.4 s at 10 fps: 254 frames over 0.16 of the scroll is about one frame per 3 px of a
     * 4000 px story, smooth to scrub, about a third of the size of 24 fps.
     */
    fps: 10,
    /** The last frame, larger, for the push-in on the trunk (widths per tier). */
    endStill: { at: 25.3, widths: { low: 1920, medium: 2560, high: 3840 }, quality: 58 },
  },
  smoke: [
    {
      id: 'smoke-soft',
      src: 'assets-src/elements/smoke_soft_9694805/9694805-uhd_4096_2160_25fps.mp4',
      args: ['--start', '3', '--duration', '10', '--fps', '12', '--widths', '640,960,1280'],
    },
    {
      id: 'smoke-wisps',
      src: 'assets-src/elements/smoke_wisps_855024/855024-hd_1920_1080_25fps.mp4',
      args: ['--start', '0', '--duration', '10', '--fps', '12', '--widths', '480,640,960'],
    },
  ],
  photos: {
    end: {
      src: 'assets-src/photos/log_end_4153349/pexels-photo-4153349.jpeg',
      widths: { low: 1536, medium: 2048, high: 3072 },
    },
    macro: {
      src: 'assets-src/photos/log_macro_4354638/pexels-photo-4354638.jpeg',
      widths: { low: 1024, medium: 1536, high: 2304 },
    },
    board: {
      src: 'assets-src/photos/board_flat_129733/pexels-photo-129733.jpeg',
      widths: { low: 1024, medium: 1536, high: 2048 },
    },
  },
  /** AVIF quality for the photo textures (they are seen at about 1:1, so higher than frames). */
  photoQuality: 62,
  /** sharp AVIF effort for photos and stills (a handful of large images). */
  photoEffort: 4,
  out: { textures: 'public/textures/forest', sequences: 'public/sequences' },
  manifest: 'src/scenes/forest/plates/photo-manifest.json',
} as const;

const kb = (file: string) => `${(statSync(join(root, file)).size / 1024).toFixed(0)} KB`;

/** Mean linear colour of an image (on a small copy). */
async function meanLinear(file: string): Promise<[number, number, number]> {
  const { data, info } = await sharp(file)
    .rotate()
    .resize(256)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0];
  for (let i = 0; i < data.length; i += info.channels)
    for (let c = 0; c < 3; c++) sum[c]! += srgbToLinear(data[i + c]! / 255);
  const n = data.length / info.channels;
  return [sum[0]! / n, sum[1]! / n, sum[2]! / n];
}

async function buildPhotos(): Promise<Record<string, unknown>> {
  const p = FOREST_PLATES;
  mkdirSync(join(root, p.out.textures), { recursive: true });
  const manifest: Record<string, unknown> = {};
  for (const [name, photo] of Object.entries(p.photos)) {
    const src = join(root, photo.src);
    const meta = await sharp(src).metadata();
    for (const [tier, width] of Object.entries(photo.widths)) {
      const out = `${p.out.textures}/${name}-${width}.avif`;
      await sharp(src)
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .avif({ quality: p.photoQuality, effort: p.photoEffort })
        .toFile(join(root, out));
      console.log(`photo  ${name} ${tier} -> ${out} (${kb(out)})`);
    }
    manifest[name] = {
      width: meta.width,
      height: meta.height,
      mean: (await meanLinear(src)).map((v) => Number(v.toFixed(5))),
      widths: photo.widths,
    };
  }
  return manifest;
}

/** public/textures/forest/manifest.json: the files and bytes per tier, for the media report. */
function writeSetManifest(): void {
  const p = FOREST_PLATES;
  const tiers: Record<string, { files: string[]; bytes: number }> = {};
  for (const tier of ['low', 'medium', 'high'] as const) {
    const files = [
      ...Object.entries(p.photos).map(([name, ph]) => `${name}-${ph.widths[tier]}.avif`),
      `walk-end-${p.walk.endStill.widths[tier]}.avif`,
    ];
    const bytes = files.reduce((s, f) => s + statSync(join(root, p.out.textures, f)).size, 0);
    tiers[tier] = { files, bytes };
  }
  const sources = [...Object.values(p.photos).map((ph) => ph.src), p.walk.src];
  writeFileSync(
    join(root, p.out.textures, 'manifest.json'),
    `${JSON.stringify({ id: 'forest-photos', kind: 'photos', sources, tiers }, null, 2)}\n`,
  );
}

async function buildEndStill(): Promise<void> {
  const w = FOREST_PLATES.walk;
  const tmp = mkdtempSync(join(tmpdir(), 'forest-still-'));
  try {
    const png = join(tmp, 'end.png');
    execFileSync(findFfmpeg(), [
      '-v',
      'error',
      '-ss',
      String(w.endStill.at),
      '-i',
      join(root, w.src),
      '-frames:v',
      '1',
      png,
    ]);
    for (const [tier, width] of Object.entries(w.endStill.widths)) {
      const out = `${FOREST_PLATES.out.textures}/walk-end-${width}.avif`;
      await sharp(png)
        .resize({ width })
        .avif({ quality: w.endStill.quality, effort: FOREST_PLATES.photoEffort })
        .toFile(join(root, out));
      console.log(`still  walk end ${tier} -> ${out} (${kb(out)})`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Runs scripts/encode-sequence.ts in a child process (it uses every core). */
function encode(src: string, id: string, args: readonly string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('npx', ['tsx', 'scripts/encode-sequence.ts', src, '--id', id, ...args], {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, UV_THREADPOOL_SIZE: '8' },
    });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${id}: exit ${code}`))));
  });
}

async function main(): Promise<void> {
  const stillsOnly = process.argv.includes('--stills-only');
  // The sequences encode in the background (all cores) while the photos encode here.
  const w = FOREST_PLATES.walk;
  const sequences = stillsOnly
    ? Promise.resolve()
    : (async () => {
        for (const s of FOREST_PLATES.smoke) await encode(s.src, s.id, [...s.args, '--grey']);
        await encode(w.src, w.id, ['--fps', String(w.fps)]);
      })();
  const photos = await buildPhotos();
  const manifestFile = join(root, FOREST_PLATES.manifest);
  mkdirSync(dirname(manifestFile), { recursive: true });
  writeFileSync(manifestFile, `${JSON.stringify(photos, null, 2)}\n`);
  console.log(`wrote  ${FOREST_PLATES.manifest}`);
  await buildEndStill();
  writeSetManifest();
  await sequences;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
