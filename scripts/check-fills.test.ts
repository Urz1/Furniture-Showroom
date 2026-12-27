/**
 * The client-mode gate (npm run check-fills -- --client) is what stands between the site and a
 * launch with a hole in it. These tests run the real script and check it against two independent
 * readings of the repo: a plain scan of every source line, and a walk of the content the pages
 * actually render (where one shared marker, like the ASK fields in products.ts, fills many records).
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import * as branches from '@/content/branches';
import * as brand from '@/content/brand';
import * as copy from '@/content/copy';
import * as products from '@/content/products';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
/** One FILL marker: "[[FILL: what is missing]]". */
const MARKER = /\[\[FILL:[^\]]*\]\]/g;
/** The file that defines the marker (pattern and helpers), not a fact to fill. */
const DEFINITION = 'src/content/fill.ts';
/** The script spawns tsx and imports every content module; give it room on a busy machine. */
const RUN_TIMEOUT_MS = 60_000;

interface Run {
  code: number;
  out: string;
  /** "file:line" for every marker line the report lists. */
  listed: Set<string>;
}

function runClientCheck(): Run {
  let out: string;
  let code = 0;
  try {
    out = execFileSync('npx', ['tsx', 'scripts/check-fills.ts', '--client'], {
      cwd: root,
      encoding: 'utf8',
    });
  } catch (error) {
    const e = error as { status: number; stdout: string };
    code = e.status;
    out = e.stdout;
  }
  const listed = new Set<string>();
  let file = '';
  for (const line of out.split('\n')) {
    const header = /^ {2}(\S+)$/.exec(line);
    const hit = /^ {4}L(\d+): /.exec(line);
    if (header?.[1]) file = header[1];
    else if (hit) listed.add(`${file}:${hit[1]}`);
  }
  return { code, out, listed };
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

/** Every source line holding a marker, found without the script's own helpers. */
function scanSource(): Map<string, string> {
  const lines = new Map<string, string>();
  for (const full of walk(join(root, 'src'))) {
    const file = relative(root, full);
    if (
      file === DEFINITION ||
      /\.test\.tsx?$/.test(file) ||
      !/\.(tsx?|jsx?|json|css|mdx?)$/.test(file)
    )
      continue;
    readFileSync(full, 'utf8')
      .split('\n')
      .forEach((text, i) => {
        if (text.includes('[[FILL')) lines.set(`${file}:${i + 1}`, text);
      });
  }
  return lines;
}

/** Every distinct marker in the content the site renders. */
function renderedMarkers(): Set<string> {
  const found = new Set<string>();
  const seen = new Set<object>();
  const visit = (v: unknown): void => {
    if (typeof v === 'string') for (const m of v.match(MARKER) ?? []) found.add(m);
    else if (v && typeof v === 'object' && !seen.has(v)) {
      seen.add(v);
      Object.values(v).forEach(visit);
    }
  };
  [brand, branches, copy, products].forEach(visit);
  return found;
}

describe('check-fills --client', () => {
  let run: Run;
  beforeAll(() => {
    run = runClientCheck();
  }, RUN_TIMEOUT_MS);

  it('fails while any FILL remains', () => {
    expect(run.code).toBe(1);
    expect(run.out).toContain('Client check FAILED');
  });

  it('lists every source line that holds a marker, and nothing else', () => {
    const source = scanSource();
    expect(source.size).toBeGreaterThan(0);
    expect([...run.listed].sort()).toEqual([...source.keys()].sort());
  });

  it('reports the true count', () => {
    expect(run.out).toContain(`[[FILL markers: ${scanSource().size}`);
  });

  it('covers every marker the pages render', () => {
    const source = scanSource();
    const listedText = [...run.listed].map((k) => source.get(k) ?? '').join('\n');
    const rendered = renderedMarkers();
    expect(rendered.size).toBeGreaterThan(0);
    const missing = [...rendered].filter((m) => !listedText.includes(m));
    expect(missing).toEqual([]);
  });

  it('skips the file that defines the marker', () => {
    expect([...run.listed].some((k) => k.startsWith(`${DEFINITION}:`))).toBe(false);
  });
});
