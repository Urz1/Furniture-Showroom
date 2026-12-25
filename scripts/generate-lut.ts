/**
 * npx tsx scripts/generate-lut.ts
 *
 * Writes THE look LUT (Realism.md: one grade, a single LUT): a gentle film-stock look applied in
 * display space after AgX, identically to footage, splats and meshes.
 *   assets-src/grade/tidwood-look.cube   editable source (Resolve, Nuke, Photoshop all read .cube)
 *   public/grade/tidwood-look.png        what ships: a 33 x 1089 vertical strip (THREE.LUTImageLoader)
 *
 * The look is subtle on purpose: the colour story (cold dawn -> warm workshop -> daylight -> dusk)
 * lives in each scene's light; the LUT is the film stock they are all shot on.
 * To use a colourist's LUT instead, drop its .cube in assets-src/grade and run with --from file.cube.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIZE = 33;
const CUBE = join(root, 'assets-src', 'grade', 'tidwood-look.cube');
const PNG = join(root, 'public', 'grade', 'tidwood-look.png');

/** The look, in display (sRGB-encoded) values 0..1. Each step's strength is its own constant. */
export const LOOK = {
  /** Lifted black: film never reaches digital zero (also keeps footage and CG blacks equal). */
  black: 0.012,
  /** Shoulder: values above this roll off softly instead of clipping. */
  shoulderStart: 0.86,
  /** How much the shoulder compresses: white (1.0) ends at 1 - 0.14 x this (0.972 here). */
  shoulderStrength: 0.2,
  /** Shadows lean slightly cool, highlights slightly warm (RGB offsets at full weight). */
  shadowTint: [-0.006, 0.0015, 0.008],
  highlightTint: [0.008, 0.003, -0.007],
  /** Overall saturation (1 = unchanged); highlights lose a little more, like film. */
  saturation: 0.96,
  highlightDesaturation: 0.08,
} as const;

const LUMA = [0.2126, 0.7152, 0.0722];

export function look(rgb: readonly number[]): [number, number, number] {
  let [r, g, b] = rgb as [number, number, number];
  const shoulder = (x: number) => {
    const s = LOOK.shoulderStart;
    if (x <= s) return x;
    // Slope 1 where it starts (no kink), easing off: input 1.0 lands on s + (1 - s) * (1 - k).
    const t = (x - s) / (1 - s);
    return s + (1 - s) * (t - LOOK.shoulderStrength * t * t);
  };
  r = shoulder(r);
  g = shoulder(g);
  b = shoulder(b);
  const l = LUMA[0]! * r + LUMA[1]! * g + LUMA[2]! * b;
  const sat = LOOK.saturation - LOOK.highlightDesaturation * l * l;
  r = l + (r - l) * sat;
  g = l + (g - l) * sat;
  b = l + (b - l) * sat;
  const ws = (1 - l) ** 2;
  const wh = l * l;
  r += LOOK.shadowTint[0] * ws + LOOK.highlightTint[0] * wh;
  g += LOOK.shadowTint[1] * ws + LOOK.highlightTint[1] * wh;
  b += LOOK.shadowTint[2] * ws + LOOK.highlightTint[2] * wh;
  const lift = (x: number) => Math.min(1, Math.max(0, LOOK.black + (1 - LOOK.black) * x));
  return [lift(r), lift(g), lift(b)];
}

/** Parse a .cube file (LUT_3D_SIZE, red fastest), for --from. */
export function parseCube(text: string): { size: number; data: number[][] } {
  let size = 0;
  const data: number[][] = [];
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    if (!l || l.startsWith('#')) continue;
    if (l.startsWith('LUT_3D_SIZE')) size = Number(l.split(/\s+/)[1]);
    else if (/^[-\d.]/.test(l)) data.push(l.split(/\s+/).map(Number));
  }
  if (!size || data.length !== size ** 3) throw new Error('not a 3D .cube LUT');
  return { size, data };
}

async function main(): Promise<void> {
  const fromIdx = process.argv.indexOf('--from');
  let size = SIZE;
  let entries: number[][];
  if (fromIdx > 0) {
    const parsed = parseCube(readFileSync(process.argv[fromIdx + 1]!, 'utf8'));
    size = parsed.size;
    entries = parsed.data;
  } else {
    entries = [];
    for (let bi = 0; bi < size; bi++)
      for (let gi = 0; gi < size; gi++)
        for (let ri = 0; ri < size; ri++)
          entries.push(look([ri / (size - 1), gi / (size - 1), bi / (size - 1)]));
    mkdirSync(dirname(CUBE), { recursive: true });
    writeFileSync(
      CUBE,
      `# Tidwood look (scripts/generate-lut.ts). Display-referred, applied after AgX.\n` +
        `TITLE "tidwood-look"\nLUT_3D_SIZE ${size}\n` +
        entries.map((e) => e.map((v) => v.toFixed(6)).join(' ')).join('\n') +
        '\n',
    );
  }
  // Vertical strip: slice b at rows b*size .. b*size+size-1, g down the slice, r across.
  const px = Buffer.alloc(size * size * size * 4);
  entries.forEach((e, i) => {
    px[i * 4] = Math.round(e[0]! * 255);
    px[i * 4 + 1] = Math.round(e[1]! * 255);
    px[i * 4 + 2] = Math.round(e[2]! * 255);
    px[i * 4 + 3] = 255;
  });
  mkdirSync(dirname(PNG), { recursive: true });
  await sharp(px, { raw: { width: size, height: size * size, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(PNG);
  console.log(`LUT ${size}^3 -> ${PNG.replace(`${root}/`, '')}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
