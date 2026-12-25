import { describe, expect, it } from 'vitest';
import { LOOK, look, parseCube } from './generate-lut';

describe('look LUT', () => {
  it('lifts black, rolls white off softly and never inverts tones', () => {
    expect(look([0, 0, 0])[1]).toBeCloseTo(LOOK.black + LOOK.shadowTint[1], 3);
    const white = look([1, 1, 1]);
    expect(white[1]).toBeLessThan(1);
    expect(white[1]).toBeGreaterThan(0.95);
    let prev = -1;
    for (let x = 0; x <= 1.0001; x += 0.05) {
      const g = look([x, x, x])[1];
      expect(g).toBeGreaterThan(prev);
      prev = g;
    }
  });

  it('stays subtle: mid grey moves by under 2%', () => {
    const [r, g, b] = look([0.5, 0.5, 0.5]);
    for (const v of [r, g, b]) expect(Math.abs(v - 0.5)).toBeLessThan(0.02);
  });

  it('parses .cube files', () => {
    const cube = `TITLE "t"\nLUT_3D_SIZE 2\n${Array.from({ length: 8 }, () => '0 0.5 1').join('\n')}\n`;
    expect(parseCube(cube).size).toBe(2);
    expect(() => parseCube('LUT_3D_SIZE 2\n0 0 0')).toThrow();
  });
});
