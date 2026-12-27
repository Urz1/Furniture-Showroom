/**
 * npm run assets:pieces
 *
 * Maika's frames (assets-src/maika, git LFS) -> public/images/maika/<stem>-<width>.{avif,webp}
 * plus src/content/generated/maikaImages.json (sizes, widths, blur placeholder, average colour).
 * - Reads every frame listed in products.ts plus PIECE_IMAGES.extra (hero and backdrops).
 * - Prefers a same-name HD copy in assets-src/maika/hd/ (or $MAIKA_HD_DIR) when its aspect ratio
 *   matches, so the crop (and any caption cut off the frame) stays the same.
 * - Never crops or upscales: the full frame is kept, logo included (top-right corner).
 * - Originals are never touched. Unchanged frames are skipped; --force rebuilds everything.
 * - Exits 1 if any output is over PIECE_IMAGES.maxFileKB or a source is missing.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { products } from '../src/content/products';
import { FORMATS, outputName, stemOf, type ImageEntry } from '../src/content/images';
import { hdUsable, PIECE_IMAGES, widthsFor } from './lib/pieceImages';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');
const hdDir = process.env.MAIKA_HD_DIR ?? join(root, PIECE_IMAGES.hdDir);
const outDir = join(root, PIECE_IMAGES.outDir);
const manifestPath = join(root, PIECE_IMAGES.manifest);

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');

async function build(src: string, previous: ImageEntry | undefined): Promise<ImageEntry> {
  const framePath = join(root, PIECE_IMAGES.sourceRoot, src);
  if (!existsSync(framePath)) throw new Error(`missing source ${framePath}`);
  const frameMeta = await sharp(framePath).metadata();
  const frame = { width: frameMeta.width!, height: frameMeta.height! };
  const hdPath = join(hdDir, src.split('/').at(-1)!);
  let input = framePath;
  let size = frame;
  if (existsSync(hdPath)) {
    const m = await sharp(hdPath).metadata();
    const hd = { width: m.width!, height: m.height! };
    if (hdUsable(frame, hd)) {
      input = hdPath;
      size = hd;
    } else
      console.warn(`  ! ${src}: HD copy has a different crop or is not larger; using the frame`);
  }
  const st = statSync(input);
  const stamp = `${input === hdPath ? 'hd' : 'frame'}:${st.size}:${Math.round(st.mtimeMs)}`;
  const stem = stemOf(src);
  const widths = widthsFor(size.width);
  const outputs = widths.flatMap((w) => FORMATS.map((f) => join(outDir, outputName(stem, w, f))));
  if (!force && previous?.stamp === stamp && outputs.every((o) => existsSync(o))) return previous;

  const image = sharp(input, { limitInputPixels: false }).rotate();
  for (const w of widths) {
    const resized = image.clone().resize({ width: w, withoutEnlargement: true });
    await resized
      .clone()
      .avif({ quality: PIECE_IMAGES.quality.avif, effort: PIECE_IMAGES.avifEffort })
      .toFile(join(outDir, outputName(stem, w, 'avif')));
    await resized
      .clone()
      .webp({ quality: PIECE_IMAGES.quality.webp })
      .toFile(join(outDir, outputName(stem, w, 'webp')));
  }
  const blur = await image
    .clone()
    .resize({ width: PIECE_IMAGES.blur.width })
    .webp({ quality: PIECE_IMAGES.blur.quality })
    .toBuffer();
  const { channels } = await image.clone().stats();
  const color = `#${hex(channels[0]!.mean)}${hex(channels[1]!.mean)}${hex(channels[2]!.mean)}`;
  return {
    width: size.width,
    height: size.height,
    hd: input === hdPath,
    widths,
    blur: `data:image/webp;base64,${blur.toString('base64')}`,
    color,
    stamp,
  };
}

async function main(): Promise<void> {
  mkdirSync(outDir, { recursive: true });
  mkdirSync(dirname(manifestPath), { recursive: true });
  const previous: Record<string, ImageEntry> = existsSync(manifestPath)
    ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, ImageEntry>)
    : {};
  const sources = [
    ...new Set([...products.flatMap((p) => p.images.map((i) => i.src)), ...PIECE_IMAGES.extra]),
  ];
  const manifest: Record<string, ImageEntry> = {};
  // Frames encode in parallel (sharp is single-threaded per AVIF encode): half the cores.
  const workers = Math.max(1, Math.floor(availableParallelism() / 2));
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < sources.length) {
        const src = sources[next++]!;
        const stem = stemOf(src);
        const e = await build(src, previous[stem]);
        manifest[stem] = e;
        done++;
        console.log(
          `${String(done).padStart(3)}/${sources.length} ${stem} ${e.hd ? 'HD' : '  '} ${e.widths.join(',')}`,
        );
      }
    }),
  );
  // Stable manifest order (source order), whatever order the workers finished in.
  const ordered = Object.fromEntries(sources.map((s) => [stemOf(s), manifest[stemOf(s)]!]));
  // Drop outputs no longer listed (a frame removed from products.ts).
  const keep = new Set(
    Object.entries(manifest).flatMap(([stem, e]) =>
      e.widths.flatMap((w) => FORMATS.map((f) => outputName(stem, w, f))),
    ),
  );
  for (const f of readdirSync(outDir)) if (!keep.has(f)) unlinkSync(join(outDir, f));
  writeFileSync(manifestPath, `${JSON.stringify(ordered, null, 2)}\n`);

  let total = 0;
  const over: string[] = [];
  for (const f of readdirSync(outDir)) {
    const kb = statSync(join(outDir, f)).size / 1024;
    total += kb;
    if (kb > PIECE_IMAGES.maxFileKB) over.push(`${f} ${kb.toFixed(0)} KB`);
  }
  const hd = Object.values(manifest).filter((e) => e.hd).length;
  console.log(
    `\n${sources.length} frames (${hd} from HD), ${keep.size} files, ${(total / 1024).toFixed(1)} MB in ${PIECE_IMAGES.outDir}`,
  );
  if (over.length) {
    console.error(`Over ${PIECE_IMAGES.maxFileKB} KB:\n  ${over.join('\n  ')}`);
    process.exit(1);
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
