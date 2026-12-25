/** Pure logic for scripts/check-fills.ts (unit-tested in fills.test.ts). */

/** Marker used in stage prompts for client facts still to be supplied. */
export const FILL_MARKER = '[[FILL';

export interface FillHit {
  file: string;
  line: number;
  text: string;
}

export interface DemoHit {
  file: string;
  /** Path to the record inside the module's exports, e.g. "products[2]". */
  path: string;
}

export function findFillMarkers(files: { path: string; text: string }[]): FillHit[] {
  const hits: FillHit[] = [];
  for (const { path, text } of files) {
    text.split('\n').forEach((lineText, i) => {
      if (lineText.includes(FILL_MARKER))
        hits.push({ file: path, line: i + 1, text: lineText.trim() });
    });
  }
  return hits;
}

/** Walks any exported value and returns the path of every object with source: "demo". */
export function findDemoRecords(file: string, value: unknown, path = ''): DemoHit[] {
  const seen = new Set<object>();
  const hits: DemoHit[] = [];
  const visit = (node: unknown, at: string): void => {
    if (node === null || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      node.forEach((item, i) => visit(item, `${at}[${i}]`));
      return;
    }
    const record = node as Record<string, unknown>;
    if (record.source === 'demo') hits.push({ file, path: at || '(module)' });
    for (const [key, child] of Object.entries(record)) {
      if (key !== 'source') visit(child, at ? `${at}.${key}` : key);
    }
  };
  visit(value, path);
  return hits;
}

export function groupByFile<T extends { file: string }>(hits: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const hit of hits) groups.set(hit.file, [...(groups.get(hit.file) ?? []), hit]);
  return groups;
}

/** Exit code: demo mode always passes; --client fails while any marker or demo record remains. */
export function exitCode(clientMode: boolean, fills: number, demos: number): 0 | 1 {
  return clientMode && fills + demos > 0 ? 1 : 0;
}
