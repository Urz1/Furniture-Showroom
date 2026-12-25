/**
 * npm run build:check
 *
 * Measures the initial JS of / : every <script src> in the prerendered HTML, gzipped. Lazy chunks
 * (the 3D Experience, detect-gpu, leva) are loaded later via dynamic import and are not in the HTML,
 * so they are excluded by construction. Fails if the total is over the CLAUDE.md budget.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

/** Initial JS budget from CLAUDE.md, gzipped. */
const BUDGET_KB = 250;
const KB = 1024;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = join(root, '.next');
const HTML = join(NEXT, 'server', 'app', 'index.html');

function gz(buf: Buffer | string): number {
  return gzipSync(buf, { level: 9 }).length;
}

function chunkFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    return e.isDirectory() ? chunkFiles(full) : e.name.endsWith('.js') ? [full] : [];
  });
}

if (!existsSync(HTML)) {
  console.error('No prerendered .next/server/app/index.html. Run `next build` first.');
  process.exit(1);
}

const html = readFileSync(HTML, 'utf8');
const srcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]!);
const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
  (m) => m[1]!,
);

let total = 0;
const rows = srcs.map((src) => {
  const file = join(NEXT, src.replace(/^\/_next\//, '').split('?')[0]!);
  const buf = readFileSync(file);
  const size = gz(buf);
  total += size;
  return {
    file: src,
    raw: `${(buf.length / KB).toFixed(1)} KB`,
    gzip: `${(size / KB).toFixed(1)} KB`,
  };
});
const inlineGz = inline.reduce((sum, s) => sum + gz(s), 0);

const allChunks = chunkFiles(join(NEXT, 'static', 'chunks'));
const initialSet = new Set(rows.map((r) => r.file.split('/').pop()));
const lazyGz = allChunks
  .filter((f) => !initialSet.has(f.split('/').pop()))
  .reduce((sum, f) => sum + gz(readFileSync(f)), 0);

console.table(rows);
console.log(
  `Initial JS (external <script src>, gzipped): ${(total / KB).toFixed(1)} KB / ${BUDGET_KB} KB`,
);
console.log(`Inline scripts (RSC payload, gzipped):        ${(inlineGz / KB).toFixed(1)} KB`);
console.log(`Lazy chunks not in initial load (gzipped):    ${(lazyGz / KB).toFixed(1)} KB`);

if (total / KB > BUDGET_KB) {
  console.error(`Initial JS over budget by ${(total / KB - BUDGET_KB).toFixed(1)} KB`);
  process.exit(1);
}
