/**
 * The Ethiopic characters the site needs (shared by scripts/subset-ethiopic.ts and its test):
 * every one written anywhere in src/, plus the numerals and punctuation the helpers can output.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

/** Ethiopic, Ethiopic Supplement, Ethiopic Extended and Extended-A. */
export const ETHIOPIC_RE = /[\u1200-\u139f\u2d80-\u2ddf\uab00-\uab2f]/gu;
/** Always kept: wordspace and full stop (U+1360 to U+1368) and numerals (U+1369 to U+137C),
 *  so src/content/format.ts ethiopicNumeral never falls back to another font. */
const ALWAYS = Array.from({ length: 0x137c - 0x1360 + 1 }, (_, i) =>
  String.fromCodePoint(0x1360 + i),
);
const TEXT_EXTENSIONS = new Set(['.ts', '.tsx', '.css', '.json']);

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
}

/** Sorted, unique Ethiopic characters used in `srcDir` plus ALWAYS. */
export function ethiopicCharsIn(srcDir: string): string[] {
  const set = new Set(ALWAYS);
  for (const file of walk(srcDir)) {
    if (!TEXT_EXTENSIONS.has(extname(file)) || file.endsWith('.test.ts')) continue;
    for (const m of readFileSync(file, 'utf8').matchAll(ETHIOPIC_RE)) set.add(m[0]);
  }
  return [...set].sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!);
}
