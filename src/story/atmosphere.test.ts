import { describe, expect, it } from 'vitest';
import { createAtmosphereSample, parseAtmosphereKeys, sampleAtmosphere } from './atmosphere';
import { ATMOSPHERE } from './timeline';

const keys = parseAtmosphereKeys([
  { at: 0, background: '#000000', fog: '#000000', fogDensity: 0.1, placeholder: 0 },
  { at: 0.5, background: '#ffffff', fog: '#ffffff', fogDensity: 0, placeholder: 1 },
]);

describe('atmosphere', () => {
  it('hits each key exactly and clamps outside the range', () => {
    const out = createAtmosphereSample();
    expect(sampleAtmosphere(-1, out, keys).fogDensity).toBe(0.1);
    expect(sampleAtmosphere(0.5, out, keys).placeholder).toBe(1);
    expect(sampleAtmosphere(2, out, keys).background.r).toBe(1);
  });

  it('blends linearly between keys', () => {
    const out = sampleAtmosphere(0.25, createAtmosphereSample(), keys);
    expect(out.fogDensity).toBeCloseTo(0.05);
    expect(out.placeholder).toBeCloseTo(0.5);
  });

  it('has sorted keys, forest fog on and placeholder lights off in the forest', () => {
    for (let i = 1; i < ATMOSPHERE.length; i++)
      expect(ATMOSPHERE[i]!.at).toBeGreaterThan(ATMOSPHERE[i - 1]!.at);
    const out = createAtmosphereSample();
    for (const p of [0, 0.06, 0.12, 0.17]) {
      sampleAtmosphere(p, out);
      expect(out.fogDensity).toBeGreaterThan(0);
      expect(out.placeholder).toBe(0);
    }
  });
});
