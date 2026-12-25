/**
 * Copies detect-gpu's benchmark JSON into public/gpu-benchmarks so the tier check never calls a CDN.
 * Runs on postinstall.
 */
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules', 'detect-gpu', 'dist', 'benchmarks');
const to = join(root, 'public', 'gpu-benchmarks');

if (!existsSync(from)) {
  console.warn(`[copy-gpu-benchmarks] ${from} not found; tier detection will use the heuristic.`);
} else {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
  console.log('[copy-gpu-benchmarks] copied detect-gpu benchmarks to public/gpu-benchmarks');
}
