import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ethiopicCharsIn } from './lib/ethiopicChars';

const root = join(__dirname, '..');

describe('Ethiopic font subset', () => {
  it('covers every Ethiopic character in src/ (else run npm run fonts:ethiopic)', () => {
    const shipped = new Set<string>(
      JSON.parse(readFileSync(join(root, 'public/fonts/ethiopic/chars.json'), 'utf8')),
    );
    const missing = ethiopicCharsIn(join(root, 'src')).filter((c) => !shipped.has(c));
    expect(missing).toEqual([]);
  });
});
