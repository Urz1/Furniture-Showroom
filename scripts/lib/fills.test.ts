import { describe, expect, it } from 'vitest';
import { exitCode, findDemoRecords, findFillMarkers, groupByFile } from './fills';

describe('findFillMarkers', () => {
  it('finds markers with line numbers', () => {
    const hits = findFillMarkers([
      { path: 'a.ts', text: 'const x = 1;\nconst name = "[[FILL: brand name]]";' },
      { path: 'b.ts', text: 'nothing here' },
    ]);
    expect(hits).toEqual([{ file: 'a.ts', line: 2, text: 'const name = "[[FILL: brand name]]";' }]);
  });
});

describe('findDemoRecords', () => {
  it('finds nested demo records and skips client ones', () => {
    const value = {
      source: 'demo',
      branches: [
        { source: 'demo', name: 'A' },
        { source: 'client', name: 'B' },
      ],
    };
    expect(findDemoRecords('c.ts', value, 'brand').map((h) => h.path)).toEqual([
      'brand',
      'brand.branches[0]',
    ]);
  });
  it('handles cycles and primitives', () => {
    const a: Record<string, unknown> = { source: 'demo' };
    a.self = a;
    expect(findDemoRecords('c.ts', a, 'a')).toHaveLength(1);
    expect(findDemoRecords('c.ts', 'demo', 'x')).toEqual([]);
  });
});

describe('groupByFile', () => {
  it('groups hits', () => {
    const groups = groupByFile([{ file: 'a' }, { file: 'b' }, { file: 'a' }]);
    expect(groups.get('a')).toHaveLength(2);
    expect(groups.get('b')).toHaveLength(1);
  });
});

describe('exitCode', () => {
  it('passes in demo mode regardless', () => expect(exitCode(false, 3, 10)).toBe(0));
  it('fails in client mode while anything remains', () => {
    expect(exitCode(true, 0, 1)).toBe(1);
    expect(exitCode(true, 1, 0)).toBe(1);
    expect(exitCode(true, 0, 0)).toBe(0);
  });
});
