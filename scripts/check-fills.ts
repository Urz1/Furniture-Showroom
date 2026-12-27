/**
 * npm run check-fills              lists [[FILL markers in src/ and source: "demo" content records.
 * npm run check-fills -- --client  same, but exits 1 if anything remains (run before a client launch).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { exitCode, findDemoRecords, findFillMarkers, groupByFile, type DemoHit } from './lib/fills';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'src');
const CONTENT = join(SRC, 'content');
const TEXT_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.mdx', '.css']);
/** Content modules that hold schemas only, not records. */
const NON_RECORD_MODULES = new Set(['schemas.ts']);
/** Defines the marker itself (pattern, type, helpers), so it holds no fact still to be filled. */
const MARKER_DEFINITION = join(CONTENT, 'fill.ts');

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });
}

async function main(): Promise<void> {
  const clientMode = process.argv.includes('--client');

  const sourceFiles = walk(SRC)
    .filter(
      (f) => TEXT_EXTENSIONS.has(extname(f)) && !/\.test\.tsx?$/.test(f) && f !== MARKER_DEFINITION,
    )
    .map((f) => ({ path: relative(root, f), text: readFileSync(f, 'utf8') }));
  const fills = findFillMarkers(sourceFiles);

  const demos: DemoHit[] = [];
  const contentModules = readdirSync(CONTENT).filter(
    (f) => extname(f) === '.ts' && !f.endsWith('.test.ts') && !NON_RECORD_MODULES.has(f),
  );
  for (const file of contentModules) {
    const mod = (await import(pathToFileURL(join(CONTENT, file)).href)) as Record<string, unknown>;
    for (const [name, value] of Object.entries(mod)) {
      demos.push(...findDemoRecords(relative(root, join(CONTENT, file)), value, name));
    }
  }

  console.log(`[[FILL markers: ${fills.length}`);
  for (const [file, hits] of groupByFile(fills)) {
    console.log(`  ${file}`);
    for (const h of hits) console.log(`    L${h.line}: ${h.text}`);
  }
  console.log(`source: "demo" records: ${demos.length}`);
  for (const [file, hits] of groupByFile(demos)) {
    console.log(`  ${file} (${hits.length})`);
    for (const h of hits) console.log(`    ${h.path}`);
  }

  const code = exitCode(clientMode, fills.length, demos.length);
  if (clientMode) {
    console.log(
      code === 0
        ? '\nClient check passed.'
        : '\nClient check FAILED: replace every item above with approved client data.',
    );
  } else {
    console.log('\nReport only (use --client to enforce before launch).');
  }
  process.exit(code);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
