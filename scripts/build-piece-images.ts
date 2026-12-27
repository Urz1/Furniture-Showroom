/**
 * npm run assets:pieces
 *
 * The pieces page's photos -> public/images/pieces/<stem>-<width>.{avif,webp} plus
 * src/content/generated/pieceImages.json (size, widths, blur placeholder, average colour and,
 * for stock photos, the credit from assets-src/stock/stock.json).
 * - Reads every photo in src/content/collections.ts (collections and page photos) plus
 *   PIECE_IMAGES.extra (stills of the story).
 * - Never crops or upscales; the page crops around each photo's focal point.
 * - Originals are never touched. Unchanged sources are skipped; --force rebuilds everything.
 * - Exits 1 if any output is over PIECE_IMAGES.maxFileKB, a source is missing, or a stock photo
 *   has no credit.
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
import { collections, pagePhotos } from '../src/content/collections';
import { FORMATS, outputName, stemOf, type ImageEntry } from '../src/content/images';
import { PIECE_IMAGES, widthsFor } from './lib/pieceImages';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');
const outDir = join(root, PIECE_IMAGES.outDir);
const manifestPath = join(root, PIECE_IMAGES.manifest);

interface StockRecord {
  name: string;
  author: string;
  page: string;
  licence: string;
}
const stock = new Map(
  (JSON.parse(readFileSync(join(root, PIECE_IMAGES.stockManifest), 'utf8')) as StockRecord[]).map(
    (r) => [r.name, r],
  ),
);

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0');

function creditFor(src: string): ImageEntry['credit'] {
  if (!src.startsWith('stock/')) return undefined;
  const r = stock.get(stemOf(src));
  if (!r) throw new Error(`${src} has no credit in ${PIECE_IMAGES.stockManifest}`);
  return { author: r.author, page: r.page, licence: r.licence };
}

async function build(src: string, previous: ImageEntry | undefined): Promise<ImageEntry> {
  const input = join(root, PIECE_IMAGES.sourceRoot, src);
  if (!existsSync(input)) throw new Error(`missing source ${input}`);
  const meta = await sharp(input).metadata();
  const size = { width: meta.width!, height: meta.height! };
  const st = statSync(input);
  const stamp = `${st.size}:${Math.round(st.mtimeMs)}`;
  const stem = stemOf(src);
  const widths = widthsFor(size.width);
  const credit = creditFor(src);
  const outputs = widths.flatMap((w) => FORMATS.map((f) => join(outDir, outputName(stem, w, f))));
  if (!force && previous?.stamp === stamp && outputs.every((o) => existsSync(o)))
    return { ...previous, credit };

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
    widths,
    blur: `data:image/webp;base64,${blur.toString('base64')}`,
    color,
    stamp,
    credit,
  };
}

async function main(): Promise<void> {
  mkdirSync(outDir, { recursive: true });
  mkdirSync(dirname(manifestPath), { recursive: true });
  const previous: Record<string, ImageEntry> = existsSync(manifestPath)
    ? (JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, ImageEntry>)
    : {};
  const sources = [
    ...new Set([
      pagePhotos.hero.src,
      ...collections.flatMap((c) => c.photos.map((p) => p.src)),
      pagePhotos.closing.src,
      ...PIECE_IMAGES.extra,
    ]),
  ];
  const manifest: Record<string, ImageEntry> = {};
  // Photos encode in parallel (sharp is single-threaded per AVIF encode): half the cores.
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
        console.log(`${String(done).padStart(3)}/${sources.length} ${stem} ${e.widths.join(',')}`);
      }
    }),
  );
  // Stable manifest order (source order), whatever order the workers finished in.
  const ordered = Object.fromEntries(sources.map((s) => [stemOf(s), manifest[stemOf(s)]!]));
  // Drop outputs no longer listed.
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
  console.log(
    `\n${sources.length} photos, ${keep.size} files, ${(total / 1024).toFixed(1)} MB in ${PIECE_IMAGES.outDir}`,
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
