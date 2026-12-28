/**
 * npm run fonts:ethiopic
 *
 * Subsets Noto Serif Ethiopic and Noto Sans Ethiopic (OFL, from @fontsource-variable, weight
 * axis kept) to the Ethiopic characters the site uses (scripts/lib/ethiopicChars.ts), into
 * public/fonts/ethiopic/. The full Ethiopic files are about 180 KB each; these are a few KB, so
 * the Amharic accents cost almost nothing on a phone. Rerun after adding Amharic copy: the
 * content test fails until the subset covers it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';
import { ethiopicCharsIn } from './lib/ethiopicChars';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public/fonts/ethiopic');
const require = createRequire(import.meta.url);

const FONTS = [
  {
    pkg: '@fontsource-variable/noto-serif-ethiopic',
    file: 'noto-serif-ethiopic-ethiopic-wght-normal.woff2',
    name: 'noto-serif-ethiopic',
  },
  {
    pkg: '@fontsource-variable/noto-sans-ethiopic',
    file: 'noto-sans-ethiopic-ethiopic-wght-normal.woff2',
    name: 'noto-sans-ethiopic',
  },
];

async function main(): Promise<void> {
  const chars = ethiopicCharsIn(join(root, 'src'));
  const text = chars.join('');
  for (const f of FONTS) {
    const src = join(dirname(require.resolve(`${f.pkg}/package.json`)), 'files', f.file);
    const input = readFileSync(src);
    const subset = await subsetFont(input, text, { targetFormat: 'woff2' });
    writeFileSync(join(out, `${f.name}.woff2`), subset);
    console.log(
      `${f.name}: ${(input.length / 1024).toFixed(1)} KB -> ${(subset.length / 1024).toFixed(1)} KB`,
    );
  }
  writeFileSync(join(out, 'chars.json'), `${JSON.stringify(chars)}\n`);
  console.log(`${chars.length} characters`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
