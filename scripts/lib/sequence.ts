/**
 * Pure helpers for scripts/encode-sequence.ts (argument parsing, tier sizes, ffmpeg arguments).
 */
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

export const TIERS = ['low', 'medium', 'high'] as const;
export type Tier = (typeof TIERS)[number];
export type Format = 'avif' | 'webp';

/** Default frame widths per tier (px). Heights follow the source aspect ratio, rounded to even. */
export const DEFAULT_WIDTHS: Record<Tier, number> = { low: 854, medium: 1280, high: 1920 };
/** Encoder quality per tier and format (sharp: 0-100). Lower tiers are smaller, not uglier. */
export const QUALITY: Record<Format, Record<Tier, number>> = {
  avif: { low: 50, medium: 52, high: 55 },
  webp: { low: 70, medium: 72, high: 75 },
};
/** sharp AVIF effort (0-9): 4 is the speed / size sweet spot for hundreds of frames. */
export const AVIF_EFFORT = 4;

export interface EncodeOptions {
  input: string;
  id: string;
  fps?: number;
  start?: number;
  duration?: number;
  grey: boolean;
  formats: Format[];
  widths: Record<Tier, number>;
  /** ffmpeg crop filter value (w:h:x:y), applied before scaling. */
  crop?: string;
  out?: string;
}

const USAGE = `usage: tsx scripts/encode-sequence.ts <video | folder of frames> --id <name>
  [--fps 24] [--start 0] [--duration 6] [--grey] [--formats avif,webp]
  [--widths 854,1280,1920] [--crop w:h:x:y] [--out public/sequences]`;

export function parseArgs(argv: readonly string[]): EncodeOptions {
  const opts: Partial<EncodeOptions> & { formats: Format[]; widths: Record<Tier, number> } = {
    grey: false,
    formats: ['avif'],
    widths: { ...DEFAULT_WIDTHS },
  };
  const num = (v: string | undefined, name: string) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) throw new Error(`--${name} needs a number\n${USAGE}`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const next = () => argv[++i];
    switch (a) {
      case '--id':
        opts.id = next();
        break;
      case '--fps':
        opts.fps = num(next(), 'fps');
        break;
      case '--start':
        opts.start = num(next(), 'start');
        break;
      case '--duration':
        opts.duration = num(next(), 'duration');
        break;
      case '--grey':
        opts.grey = true;
        break;
      case '--crop':
        opts.crop = next();
        break;
      case '--out':
        opts.out = next();
        break;
      case '--formats': {
        const f = (next() ?? '').split(',').filter(Boolean);
        if (!f.length || f.some((x) => x !== 'avif' && x !== 'webp'))
          throw new Error(`--formats takes avif and/or webp\n${USAGE}`);
        opts.formats = f as Format[];
        break;
      }
      case '--widths': {
        const w = (next() ?? '').split(',').map((x) => num(x, 'widths'));
        if (w.length !== 3) throw new Error(`--widths takes low,medium,high\n${USAGE}`);
        opts.widths = { low: w[0]!, medium: w[1]!, high: w[2]! };
        break;
      }
      default:
        if (a.startsWith('--')) throw new Error(`unknown option ${a}\n${USAGE}`);
        opts.input = a;
    }
  }
  if (!opts.input || !opts.id) throw new Error(USAGE);
  if (!/^[a-z0-9][a-z0-9-_]*$/.test(opts.id))
    throw new Error('--id: lowercase letters, digits, - and _');
  return opts as EncodeOptions;
}

/** Height for a tier width, keeping the source aspect, rounded to an even number. */
export function tierHeight(width: number, srcW: number, srcH: number): number {
  return Math.max(2, Math.round((width * srcH) / srcW / 2) * 2);
}

/** Tier widths never upscale: a tier wider than the source gets the source width. */
export function clampWidths(widths: Record<Tier, number>, srcW: number): Record<Tier, number> {
  return {
    low: Math.min(widths.low, srcW),
    medium: Math.min(widths.medium, srcW),
    high: Math.min(widths.high, srcW),
  };
}

/** ffmpeg arguments: decode the time range, crop, resample to fps, write lossless PNG frames. */
export function ffmpegArgs(o: EncodeOptions, outPattern: string, width: number): string[] {
  const filters: string[] = [];
  if (o.crop) filters.push(`crop=${o.crop}`);
  if (o.fps) filters.push(`fps=${o.fps}`);
  // Lanczos scale to the largest tier once (never up); sharp makes the smaller tiers from these.
  // Quoted, because the comma in min() would otherwise split the filter chain.
  filters.push(`scale='min(iw,${width})':-2:flags=lanczos`);
  if (o.grey) filters.push('format=gray');
  return [
    '-hide_banner',
    '-loglevel',
    'error',
    ...(o.start ? ['-ss', String(o.start)] : []),
    '-i',
    o.input,
    ...(o.duration ? ['-t', String(o.duration)] : []),
    '-vf',
    filters.join(','),
    '-an',
    '-start_number',
    '0',
    outPattern,
  ];
}

/** ffmpeg binary: the ffmpeg-static dev dependency, else one on PATH. */
export function findFfmpeg(): string {
  try {
    const req = createRequire(import.meta.url);
    const p = req('ffmpeg-static') as string | null;
    if (p && existsSync(p)) return p;
  } catch {
    // Not installed: try PATH.
  }
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {
    throw new Error('ffmpeg not found: npm install (ffmpeg-static) or install ffmpeg on PATH.');
  }
}

export function digitsFor(frameCount: number): number {
  return Math.max(4, String(frameCount - 1).length);
}
