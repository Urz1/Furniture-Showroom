/**
 * npx tsx scripts/encode-sequence.ts <video | folder of frames> --id <name> [options]
 *
 * Turns filmed footage (or a folder of rendered frames) into the scroll-scrubbed image sequences
 * the site plays (src/three/realism/sequence): AVIF and/or WebP frames per quality tier, plus
 * manifest.json, in public/sequences/<id>/. Prints per-tier frame counts and sizes.
 *
 *   --fps N         resample to N frames per second (video only; default: the source rate)
 *   --start S       start at S seconds (video only)
 *   --duration S    keep S seconds (video only)
 *   --grey          single-channel frames (filmed elements on black: dust, sawdust, mist)
 *   --formats L     avif,webp (default avif; add webp for browsers without AVIF)
 *   --widths L      low,medium,high widths in px (default 854,1280,1920; never upscaled)
 *   --crop w:h:x:y  crop before scaling
 *   --out DIR       output root (default public/sequences)
 *
 * Record each source in assets-src/LICENSES.md (Footage and elements table).
 */
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
  existsSync,
} from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

// One libvips thread per image; parallelism comes from ENCODE_JOBS (npm run encode-sequence sets
// UV_THREADPOOL_SIZE so libuv can run that many sharp jobs at once).
sharp.concurrency(1);
import {
  AVIF_EFFORT,
  QUALITY,
  TIERS,
  clampWidths,
  digitsFor,
  ffmpegArgs,
  findFfmpeg,
  parseArgs,
  tierHeight,
  type EncodeOptions,
  type Format,
  type Tier,
} from './lib/sequence';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FRAME_FILES = /\.(png|jpe?g|tiff?|webp|avif)$/i;
/** Frames encoded at once (one per core, one core left for the machine). */
const ENCODE_JOBS = Math.max(1, cpus().length - 1);

/** Source frames as files: a render folder as is, or a video extracted to PNGs with ffmpeg. */
function sourceFrames(o: EncodeOptions, tmp: string, maxWidth: number): string[] {
  if (statSync(o.input).isDirectory()) {
    return readdirSync(o.input)
      .filter((f) => FRAME_FILES.test(f))
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
      .map((f) => join(o.input, f));
  }
  const ffmpeg = findFfmpeg();
  const args = ffmpegArgs(o, join(tmp, '%06d.png'), maxWidth);
  execFileSync(ffmpeg, args, { stdio: ['ignore', 'inherit', 'inherit'] });
  return readdirSync(tmp)
    .filter((f) => f.endsWith('.png'))
    .sort()
    .map((f) => join(tmp, f));
}

function parseCrop(crop: string) {
  const [width, height, left, top] = crop.split(':').map(Number);
  return { width: width!, height: height!, left: left!, top: top! };
}

async function encodeFrame(
  file: string,
  o: EncodeOptions,
  width: number,
  height: number,
  format: Format,
  tier: Tier,
  out: string,
): Promise<number> {
  let img = sharp(file);
  // Render folders are not cropped by ffmpeg: crop here.
  if (o.crop && statSync(o.input).isDirectory()) img = img.extract(parseCrop(o.crop));
  img = img.resize(width, height, { fit: 'fill', kernel: 'lanczos3' });
  if (o.grey) img = img.toColourspace('b-w');
  const q = QUALITY[format][tier];
  img =
    format === 'avif'
      ? img.avif({ quality: q, effort: AVIF_EFFORT, chromaSubsampling: '4:2:0' })
      : img.webp({ quality: q, effort: 4 });
  await img.toFile(out);
  return statSync(out).size;
}

async function main(): Promise<void> {
  const o = parseArgs(process.argv.slice(2));
  o.input = resolve(o.input);
  if (!existsSync(o.input)) throw new Error(`input not found: ${o.input}`);
  const outDir = join(resolve(root, o.out ?? 'public/sequences'), o.id);
  const tmp = mkdtempSync(join(tmpdir(), `seq-${o.id}-`));
  try {
    const frames = sourceFrames(o, tmp, Math.max(...Object.values(o.widths)));
    if (frames.length === 0) throw new Error('no frames found');
    const meta = await sharp(frames[0]).metadata();
    const srcW = o.crop && statSync(o.input).isDirectory() ? parseCrop(o.crop).width : meta.width!;
    const srcH =
      o.crop && statSync(o.input).isDirectory() ? parseCrop(o.crop).height : meta.height!;
    const widths = clampWidths(o.widths, srcW);
    const digits = digitsFor(frames.length);
    rmSync(outDir, { recursive: true, force: true });

    const tiers = {} as Record<
      Tier,
      { width: number; height: number; formats: Format[]; bytes: Record<string, number> }
    >;
    for (const tier of TIERS) {
      const width = widths[tier];
      const height = tierHeight(width, srcW, srcH);
      const bytes: Record<string, number> = {};
      mkdirSync(join(outDir, tier), { recursive: true });
      for (const format of o.formats) {
        // AVIF encodes are single-threaded: run one per core.
        let total = 0;
        let next = 0;
        const worker = async () => {
          while (next < frames.length) {
            const i = next++;
            const name = `${String(i).padStart(digits, '0')}.${format}`;
            // Await first, then add: `total += await ...` would read total before the await and
            // lose the other workers' sums.
            const bytes = await encodeFrame(
              frames[i]!,
              o,
              width,
              height,
              format,
              tier,
              join(outDir, tier, name),
            );
            total += bytes;
          }
        };
        await Promise.all(Array.from({ length: ENCODE_JOBS }, worker));
        bytes[format] = total;
        console.log(
          `${tier.padEnd(6)} ${format} ${width}x${height}  ${frames.length} frames  ` +
            `${(total / 2 ** 20).toFixed(2)} MB  (${(total / frames.length / 1024).toFixed(1)} KB/frame)`,
        );
      }
      tiers[tier] = { width, height, formats: [...o.formats], bytes };
    }

    const fps = o.fps ?? (statSync(o.input).isDirectory() ? 24 : Number(probeFps(o.input)));
    const manifest = {
      id: o.id,
      fps,
      frameCount: frames.length,
      digits,
      grey: o.grey,
      tiers,
      source: relative(root, o.input),
    };
    writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    const all = Object.values(tiers).reduce(
      (s, t) => s + Object.values(t.bytes).reduce((a, b) => a + b, 0),
      0,
    );
    console.log(
      `\n${o.id}: ${frames.length} frames at ${fps} fps -> ${relative(root, outDir)}\n` +
        `total on disk ${(all / 2 ** 20).toFixed(2)} MB (a visitor downloads one tier and format)`,
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Source frame rate from ffmpeg's stream banner (ffmpeg-static ships no ffprobe). */
function probeFps(input: string): string {
  try {
    execFileSync(findFfmpeg(), ['-hide_banner', '-i', input], { stdio: 'pipe' });
  } catch (e) {
    const text = String((e as { stderr?: Buffer }).stderr ?? '');
    const m = /(\d+(?:\.\d+)?) fps/.exec(text);
    if (m) return m[1]!;
  }
  return '24';
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
