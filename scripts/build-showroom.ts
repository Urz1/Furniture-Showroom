/**
 * Builds the showroom's real rooms and real pieces (`npm run assets:showroom`):
 *
 * - rooms: one 360 photo of an empty room per theme (SHOWROOM.kits[theme].photo, Poly Haven
 *   CC0), turned and graded, then
 *   - public/textures/showroom/<id>-<width>.avif: the backdrop, tone-mapped through the
 *     renderer's AgX curve (display-referred, drawn untouched by tone mapping);
 *   - public/hdri/showroom/<id>-light.hdr: a small copy as the room's light and reflections;
 *   - the window light's direction, measured from the photo's brightest openings, written with
 *     the file names to src/scenes/showroom/rooms-manifest.json (imported by the scene).
 * - pieces: the scanned furniture (SHOWROOM.models of kind scan, assets-src/scans/<id>, Poly
 *   Haven CC0), turned to face +z, standing centred on the floor at their own size, textures as
 *   WebP, geometry meshopt-compressed:
 *   public/models/showroom/<slug>.glb (full textures) and <slug>-low.glb (the low tier's).
 *
 * Sources and licences: assets-src/LICENSES.md. Sizes and budgets: `npm run assets`.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { center, dedup, meshopt, prune, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { stagingPieces } from '../src/content/staging';
import { SHOWROOM } from '../src/scenes/showroom/config';
import { downsample, readHdr, writeHdr, type HdrImage } from './lib/hdr';
import { grade, toDisplay, turn } from './lib/photoSet';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const kb = (f: string) => `${(statSync(f).size / 1024).toFixed(0)} KB`;

/** Window-light measurement: share of the brightest pixels above this elevation (rad) that
 *  define the openings (windows and doors to daylight). */
const WINDOW = { minElevation: (-15 * Math.PI) / 180, share: 0.004 };

/**
 * Direction toward the room's window light: the luminance-weighted mean direction of the
 * brightest share of the photo above the floor (the windows), in three.js axes.
 */
function windowDirection(img: HdrImage): [number, number, number] {
  const { width: w, height: h, data } = img;
  const lum: { l: number; i: number }[] = [];
  for (let y = 0; y < h; y++) {
    const el = (0.5 - (y + 0.5) / h) * Math.PI;
    if (el < WINDOW.minElevation) continue;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      lum.push({
        l: 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!,
        i: y * w + x,
      });
    }
  }
  lum.sort((a, b) => b.l - a.l);
  const top = lum.slice(0, Math.max(1, Math.round(lum.length * WINDOW.share)));
  let dx = 0;
  let dy = 0;
  let dz = 0;
  for (const { l, i } of top) {
    const u = ((i % w) + 0.5) / w;
    const el = (0.5 - (Math.floor(i / w) + 0.5) / h) * Math.PI;
    const phi = (u - 0.5) * 2 * Math.PI;
    dx += l * Math.cos(phi) * Math.cos(el);
    dy += l * Math.sin(el);
    dz += l * Math.sin(phi) * Math.cos(el);
  }
  const n = Math.hypot(dx, dy, dz);
  const r3 = (v: number) => Number((v / n).toFixed(3));
  return [r3(dx), r3(dy), r3(dz)];
}

interface RoomEntry {
  id: string;
  light: string;
  set: Record<string, string>;
  window: [number, number, number];
}

async function buildRooms(): Promise<Record<string, RoomEntry>> {
  const texDir = join(root, 'public/textures/showroom');
  const hdrDir = join(root, 'public/hdri/showroom');
  mkdirSync(texDir, { recursive: true });
  mkdirSync(hdrDir, { recursive: true });
  const p = SHOWROOM.photo;
  const out: Record<string, RoomEntry> = {};
  const tiers: Record<string, { files: string[]; bytes: number }> = {};
  const sources: string[] = [];
  for (const [theme, kit] of Object.entries(SHOWROOM.kits)) {
    const ph = kit.photo;
    sources.push(ph.src);
    const img = grade(turn(readHdr(readFileSync(join(root, ph.src))), ph.yaw), ph);
    const lightName = `${ph.id}-light.hdr`;
    const lightFile = join(hdrDir, lightName);
    writeFileSync(lightFile, writeHdr(downsample(img, Math.round(img.width / p.lightWidth))));
    console.log(
      `light  ${theme}: ${ph.src} -> public/hdri/showroom/${lightName} (${kb(lightFile)})`,
    );
    const display = toDisplay(img);
    const set: Record<string, string> = {};
    for (const width of [...new Set(Object.values(p.widths))]) {
      const name = `${ph.id}-${width}.avif`;
      const file = join(texDir, name);
      await sharp(display, { raw: { width: img.width, height: img.height, channels: 3 } })
        .resize(width, width / 2, { kernel: 'lanczos3' })
        .avif({ quality: p.quality, effort: 4 })
        .toFile(file);
      console.log(`room   ${theme}: -> public/textures/showroom/${name} (${kb(file)})`);
    }
    for (const [tier, width] of Object.entries(p.widths)) {
      const name = `${ph.id}-${width}.avif`;
      set[tier] = `/textures/showroom/${name}`;
      const t = (tiers[tier] ??= { files: [], bytes: 0 });
      t.files.push(name);
      t.bytes += statSync(join(texDir, name)).size;
    }
    const window = windowDirection(downsample(img, 8));
    console.log(`window ${theme}: ${window.join(', ')}`);
    out[theme] = { id: ph.id, light: `/hdri/showroom/${lightName}`, set, window };
  }
  // The photo-set manifest `npm run assets` measures against the photo budget and the licences.
  writeFileSync(
    join(texDir, 'manifest.json'),
    `${JSON.stringify({ id: 'showroom-rooms', kind: 'photos', sources, tiers }, null, 2)}\n`,
  );
  return out;
}

async function buildPieces(): Promise<void> {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const outDir = join(root, 'public/models/showroom');
  mkdirSync(outDir, { recursive: true });
  for (const [slug, model] of Object.entries(SHOWROOM.models)) {
    if (model.kind !== 'scan') continue;
    if (!stagingPieces.some((p) => p.slug === slug)) throw new Error(`no staging piece ${slug}`);
    const src = join(root, 'assets-src/scans', model.id, `${model.id}_2k.gltf`);
    if (!existsSync(src)) throw new Error(`missing scan ${src}`);
    for (const [suffix, edge] of [
      ['', SHOWROOM.photo.scanTexture.full],
      ['-low', SHOWROOM.photo.scanTexture.low],
    ] as const) {
      const doc = await io.read(src);
      const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]!;
      // One parent turns the piece to face +z; center() then stands it centred on the floor.
      const piece = doc.createNode(slug);
      for (const child of scene.listChildren()) {
        scene.removeChild(child);
        piece.addChild(child);
      }
      piece.setRotation([0, Math.sin(model.turn / 2), 0, Math.cos(model.turn / 2)]);
      scene.addChild(piece);
      await doc.transform(
        center({ pivot: 'below' }),
        dedup(),
        prune(),
        weld(),
        textureCompress({
          encoder: sharp,
          targetFormat: 'webp',
          resize: [edge, edge],
          quality: 82,
        }),
        meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
      );
      const file = join(outDir, `${slug}${suffix}.glb`);
      await io.write(file, doc);
      console.log(`piece  ${slug}${suffix}: ${model.id} -> public/models/showroom/ (${kb(file)})`);
    }
  }
}

async function main(): Promise<void> {
  const only = process.argv.slice(2);
  if (!only.includes('--pieces-only')) {
    const rooms = await buildRooms();
    writeFileSync(
      join(root, 'src/scenes/showroom/rooms-manifest.json'),
      `${JSON.stringify({ rooms }, null, 2)}\n`,
    );
  }
  if (!only.includes('--rooms-only')) await buildPieces();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
