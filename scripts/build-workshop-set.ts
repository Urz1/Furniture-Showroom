/**
 * npx tsx scripts/build-workshop-set.ts            (npm run assets:workshop)
 *
 * Builds the real images of the workshop chapters (Realism.md: captured first):
 *   - the set: a real carpentry shop (Poly Haven carpentry_shop_02, a captured 360 HDRI), turned
 *     so its open floor lies where our bench and table stand, as
 *       public/textures/workshop/set-<width>.avif   the backdrop per tier, display-referred: the
 *                                                   very AgX curve the renderer uses, baked in
 *       public/hdri/workshop/shop-1k.hdr            the same photo, linear, for reflections and
 *                                                   image-based light (one light, one place)
 *   - sawdust: a real powder burst filmed on black (Pexels 3045163), the spray and the cloud it
 *     leaves, as grey frame sequences public/sequences/sawdust-spray/ and sawdust-cloud/
 * The floating dust reuses public/sequences/dust-falling/ (built by scripts/build-realism-lab.ts).
 * Sources and licences: assets-src/LICENSES.md. Sizes and budgets: `npm run assets`.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { downsample, readHdr, writeHdr } from './lib/hdr';
import { floorPatch, grade, soften, toDisplay, turn, type FloorSpec } from './lib/photoSet';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const WORKSHOP_SET = {
  src: 'assets-src/hdri/carpentry_shop_02/carpentry_shop_02_4k.hdr',
  /**
   * Turn (share of a full turn) applied to the photo, so the long view down the shop (lockers,
   * the doorway, the far benches) lies behind the bench as the camera sees it (it mostly looks
   * toward -z), not the drill press the photographer stood beside. Baked into both files, so
   * backdrop and reflections agree.
   */
  yaw: 0.9,
  /** Exposure (stops) of the backdrop and the light: the shop brought down to a dim, warm room. */
  exposure: -1.1,
  /** Warm grade (linear multipliers): the amber workshop of the light story. */
  tint: [1.06, 0.97, 0.84] as const,
  /** Saturation kept (1 = as shot). */
  saturation: 0.82,
  /** Backdrop widths per tier (2:1 equirect). */
  widths: { low: 2048, medium: 2048, high: 4096 },
  quality: 56,
  /** Height (m) of the photographer's camera above the floor (as WORKSHOP.set.height). */
  height: 1.45,
  /**
   * The floor patch (see floorPatch): direction (radians, atan2(z, x) in the turned photo) and
   * distance (m) of its centre from the photographer's feet, its side (m) and pixels.
   */
  floor: { azimuth: (237 * Math.PI) / 180, distance: 1.62, size: 0.8, px: 1024, quality: 60 },
  /** Downsample factor of the light copy (4k -> 1k). */
  lightFactor: 4,
  /**
   * Regions (u0, v0, u1, v1 in the unturned photo) blurred so no product label reads: the tins
   * and buckets on the photographer's bench and shelves. They are small and soft in the shot.
   */
  soften: [
    [0.165, 0.48, 0.228, 0.588],
    [0.36, 0.7, 0.42, 0.82],
    [0.425, 0.69, 0.47, 0.77],
    [0.395, 0.64, 0.435, 0.705],
    [0.44, 0.6, 0.5, 0.69],
  ] as readonly (readonly [number, number, number, number])[],
  /** Blur radius (px of the 4k photo), three box passes: about a Gaussian. */
  softenRadius: 10,
} as const;

/**
 * One real board photographed dry and oiled (shot list: docs/shots/oil-board.md). Drop the two
 * photos and board.json into the folder below and run this script; until then the pair is
 * reported absent and the site keeps the shader's oil.
 */
export const OIL_PAIR = {
  dir: 'assets-src/photos/own_oil_board',
  /** board.json: { "metres": [across, along], "crop": [x, y, w, h] (px, optional) }. */
  widths: { low: 1024, medium: 2048, high: 3072 },
  quality: 62,
  out: 'public/textures/workshop/oil',
  manifest: 'src/scenes/workshop/oil-manifest.json',
} as const;

/** The sawdust element: one filmed burst, split into its fast spray and the slow cloud. */
export const SAWDUST_ELEMENTS = [
  {
    id: 'sawdust-spray',
    src: 'assets-src/elements/powder_burst_3045163/3045163-hd_1920_1080_25fps.mp4',
    /** The grainy throw after the burst's flash (2.6 s to 5 s): single grains streaking through dark gaps, every frame. */
    args: ['--start', '2.6', '--duration', '2.4', '--fps', '25', '--widths', '480,640,960'],
  },
  {
    id: 'sawdust-cloud',
    src: 'assets-src/elements/powder_burst_3045163/3045163-hd_1920_1080_25fps.mp4',
    /** What hangs in the air afterwards (4 s to 14 s), slow: 10 fps is plenty. */
    args: ['--start', '4', '--duration', '10', '--fps', '10', '--widths', '480,640,800'],
  },
] as const;

const kb = (f: string) => `${(statSync(f).size / 1024).toFixed(0)} KB`;

function run(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn('npx', ['tsx', 'scripts/encode-sequence.ts', ...args], {
      cwd: root,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: { ...process.env, UV_THREADPOOL_SIZE: '8' },
    });
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`encode ${code}`))));
  });
}

async function buildSet(): Promise<void> {
  const s = WORKSHOP_SET;
  const source = readHdr(readFileSync(join(root, s.src)));
  const img = grade(turn(soften(source, s.soften, s.softenRadius), s.yaw), s);

  const hdrDir = join(root, 'public/hdri/workshop');
  mkdirSync(hdrDir, { recursive: true });
  const light = join(hdrDir, 'shop-1k.hdr');
  writeFileSync(light, writeHdr(downsample(img, s.lightFactor)));
  console.log(`light  ${s.src} -> public/hdri/workshop/shop-1k.hdr (${kb(light)})`);

  const texDir = join(root, 'public/textures/workshop');
  mkdirSync(texDir, { recursive: true });
  const display = toDisplay(img);
  const tiers: Record<string, { files: string[]; bytes: number }> = {};
  for (const width of [...new Set(Object.values(s.widths))]) {
    const name = `set-${width}.avif`;
    const out = join(texDir, name);
    await sharp(display, { raw: { width: img.width, height: img.height, channels: 3 } })
      .resize(width, width / 2, { kernel: 'lanczos3' })
      .avif({ quality: s.quality, effort: 4 })
      .toFile(out);
    console.log(`set    -> public/textures/workshop/${name} (${kb(out)})`);
  }
  const floor = floorPatch(img, s.floor, s.height);
  const floorOut = join(texDir, 'floor.avif');
  await sharp(toDisplay(floor), { raw: { width: floor.width, height: floor.height, channels: 3 } })
    .avif({ quality: s.floor.quality, effort: 4 })
    .toFile(floorOut);
  console.log(`floor  -> public/textures/workshop/floor.avif (${kb(floorOut)})`);
  for (const [tier, width] of Object.entries(s.widths)) {
    const name = `set-${width}.avif`;
    const files = [name, 'floor.avif'];
    tiers[tier] = { files, bytes: files.reduce((t, f) => t + statSync(join(texDir, f)).size, 0) };
  }
  // The photo-set manifest `npm run assets` measures against the photo budget and the licences.
  writeFileSync(
    join(texDir, 'manifest.json'),
    `${JSON.stringify({ id: 'workshop-set', kind: 'photos', sources: [s.src], tiers }, null, 2)}\n`,
  );
}

async function buildOilPair(): Promise<void> {
  const o = OIL_PAIR;
  const dir = join(root, o.dir);
  const manifestPath = join(root, o.manifest);
  const files = ['dry.jpg', 'oiled.jpg', 'board.json'].map((f) => join(dir, f));
  if (!files.every((f) => existsSync(f))) {
    writeFileSync(manifestPath, `${JSON.stringify({ present: false })}\n`);
    console.log(`oil    no photos in ${o.dir} yet (docs/shots/oil-board.md): shader oil stays`);
    return;
  }
  const board = JSON.parse(readFileSync(files[2]!, 'utf8')) as {
    metres: [number, number];
    crop?: [number, number, number, number];
  };
  const out = join(root, o.out);
  mkdirSync(out, { recursive: true });
  for (const [name, src] of [
    ['dry', files[0]!],
    ['oiled', files[1]!],
  ] as const) {
    for (const width of new Set(Object.values(o.widths))) {
      let img = sharp(src).rotate();
      if (board.crop) {
        const [left, top, w, h] = board.crop;
        img = img.extract({ left, top, width: w, height: h });
      }
      const file = join(out, `${name}-${width}.avif`);
      await img
        .resize({ width, withoutEnlargement: true })
        .avif({ quality: o.quality, effort: 4 })
        .toFile(file);
      console.log(`oil    -> ${o.out}/${name}-${width}.avif (${kb(file)})`);
    }
  }
  writeFileSync(
    manifestPath,
    `${JSON.stringify({ present: true, metres: board.metres, widths: o.widths })}\n`,
  );
}

async function main(): Promise<void> {
  if (process.argv.includes('--floor-probe')) return floorProbe();
  const setOnly = process.argv.includes('--set-only');
  const sequences = setOnly
    ? Promise.resolve()
    : Promise.all(
        SAWDUST_ELEMENTS.map((e) => run([e.src, '--id', e.id, '--grey', ...e.args])),
      ).then(() => undefined);
  await buildSet();
  await buildOilPair();
  await sequences;
}

/** Writes floor candidates around PROBE_DEG to /tmp (choose WORKSHOP_SET.floor). */
async function floorProbe(): Promise<void> {
  const s = WORKSHOP_SET;
  const img = grade(
    turn(soften(readHdr(readFileSync(join(root, s.src))), s.soften, s.softenRadius), s.yaw),
    s,
  );
  const f: FloorSpec = { ...s.floor };
  for (let k = 0; k < 12; k++) {
    const deg = Number(process.env.PROBE_DEG ?? 240) + ((k % 4) - 1.5) * 12;
    f.azimuth = (deg * Math.PI) / 180;
    f.distance = [1.3, 1.7, 2.1][Math.floor(k / 4)]!;
    f.size = Number(process.env.PROBE_SIZE ?? 1.1);
    f.px = 256;
    const p = floorPatch(img, f, s.height);
    await sharp(toDisplay(p), { raw: { width: p.width, height: p.height, channels: 3 } })
      .png()
      .toFile(`/tmp/floor-${k * 30}.png`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
