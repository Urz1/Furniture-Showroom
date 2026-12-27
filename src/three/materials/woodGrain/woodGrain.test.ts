import { ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { stagingPieces } from '@/content/staging';
import { describe, expect, it } from 'vitest';
import { DEFAULT_WOOD_PRESET, WOOD_PRESETS } from './config';
import { createWoodGrainMaterial, createWoodUniforms } from './material';
import { latewoodProfile, radius, ringCoordinate, slice, type V3 } from './math';
import { presetForSpecies } from './species';
import { WOOD_TIER_FEATURES, woodDefines } from './tiers';

describe('slice geometry', () => {
  it('sliceRotation 0: a face across the axis shows concentric rings', () => {
    // Points on a disc face (y = const) at equal distance from the centre have equal radius.
    const d = 0.1;
    const rs = [0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 6) * Math.PI * 2;
      return radius(slice([Math.cos(a) * d, 0.02, Math.sin(a) * d], 0, 0));
    });
    for (const r of rs) expect(r).toBeCloseTo(d, 12);
  });

  it('sliceRotation 1: a face along the axis follows r = sqrt(x^2 + d^2) (flat-sawn)', () => {
    const offset = 0.12;
    const faceY = 0.02; // the face of a plank lying in the XZ plane
    for (const x of [-0.1, -0.03, 0, 0.05, 0.11]) {
      for (const z of [-0.8, 0, 0.6]) {
        const q = slice([x, faceY, z], 1, offset);
        const d = faceY + offset;
        expect(radius(q)).toBeCloseTo(Math.hypot(x, d), 10);
      }
    }
  });

  it('sliceRotation 1: grain runs along the plank (radius constant along z)', () => {
    const a = radius(slice([0.04, 0.02, -0.7], 1, 0.12));
    const b = radius(slice([0.04, 0.02, 0.7], 1, 0.12));
    expect(a).toBeCloseTo(b, 12);
  });

  it('is continuous in sliceRotation (smooth morph)', () => {
    const p: V3 = [0.07, 0.015, 0.2];
    let prev = radius(slice(p, 0, 0.12));
    for (let s = 0.001; s <= 1; s += 0.001) {
      const r = radius(slice(p, s, 0.12));
      expect(Math.abs(r - prev)).toBeLessThan(0.002);
      prev = r;
    }
  });
});

describe('ring profile', () => {
  it('rises monotonically through the year and resets sharply at the boundary', () => {
    let prev = -1;
    for (let t = 0; t < 1; t += 0.01) {
      const lw = latewoodProfile(t, 0.35, 0.25);
      expect(lw).toBeGreaterThanOrEqual(prev);
      prev = lw;
    }
    expect(latewoodProfile(0.999, 0.35, 0.25)).toBeCloseTo(1, 5);
    expect(latewoodProfile(0, 0.35, 0.25)).toBe(0);
  });
  it('maps radius to year and position within the year', () => {
    expect(ringCoordinate(0.0105, 200)).toEqual({ year: 2, t: expect.closeTo(0.1, 9) });
  });
});

describe('material shader patching', () => {
  it('finds every injection anchor in three.js MeshPhysicalMaterial', () => {
    const mat = createWoodGrainMaterial({ params: WOOD_PRESETS.wanza, tier: 'high' });
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.physical.vertexShader,
      fragmentShader: ShaderLib.physical.fragmentShader,
    } as unknown as WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, undefined as never);
    expect(shader.vertexShader).toContain('vWoodPos = (uWoodMatrix');
    expect(shader.fragmentShader).toContain('WoodSample woodS = woodGrain');
    expect(shader.fragmentShader).toContain('diffuseColor.rgb = woodS.color;');
    expect(shader.fragmentShader).toContain('float roughnessFactor = woodS.roughness;');
    expect(shader.fragmentShader).toContain('wg_perturbNormal(-vViewPosition');
    expect(shader.fragmentShader).toContain('material.clearcoat *= woodS.oil;');
    expect(shader.fragmentShader).not.toContain('#include <color_fragment>');
    expect(Object.keys(shader.uniforms)).toContain('uSliceRotation');
  });

  it('low tier compiles a shorter shader than high', () => {
    expect(woodDefines(WOOD_TIER_FEATURES.low)).not.toContain('WOOD_RAYS');
    expect(woodDefines(WOOD_TIER_FEATURES.high)).toContain('WOOD_RAYS');
    const low = createWoodGrainMaterial({ params: WOOD_PRESETS.wanza, tier: 'low' });
    const high = createWoodGrainMaterial({ params: WOOD_PRESETS.wanza, tier: 'high' });
    expect(low.customProgramCacheKey()).not.toBe(high.customProgramCacheKey());
  });

  it('shared uniforms give two materials the same log', () => {
    const u = createWoodUniforms(WOOD_PRESETS.wanza);
    const a = createWoodGrainMaterial({ params: WOOD_PRESETS.wanza, tier: 'high', uniforms: u });
    const b = createWoodGrainMaterial({ params: WOOD_PRESETS.wanza, tier: 'high', uniforms: u });
    expect(a.userData.woodUniforms).toBe(b.userData.woodUniforms);
  });
});

describe('species presets', () => {
  it('maps every product species to a preset, defaulting to wanza', () => {
    for (const p of stagingPieces)
      expect(Object.keys(WOOD_PRESETS)).toContain(presetForSpecies(p.wood.species));
    expect(presetForSpecies('Cordia africana')).toBe('wanza');
    expect(presetForSpecies('Quercus robur')).toBe('oak');
    expect(presetForSpecies(undefined)).toBe(DEFAULT_WOOD_PRESET);
  });
});
