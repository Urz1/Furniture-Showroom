import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { FOREST } from '@/scenes/forest/config';
import {
  createTrunkGeometry,
  trunkSection,
  trunkShape,
  trunkSpine,
} from '@/scenes/forest/trunkGeometry';
import { WOOD_PRESETS } from './config';
import manifest from './scan-manifest.json';
import { createScanUniforms, END_METRES, SCAN, scanTint, speciesMean } from './scans';

describe('wood scans', () => {
  it('the end-grain scan covers the whole hero cut (no scan background on the stump)', () => {
    const h = FOREST.hero;
    const seed = FOREST.seed + h.seedOffset;
    const trunk = createTrunkGeometry({
      radius: h.radius,
      height: h.height,
      seed,
      radialSegments: h.radialSegments,
    });
    const [px, pz] = trunkSpine(trunkShape(seed), h.height, h.cutHeight);
    const rim = trunkSection(trunk, h.cutHeight);
    // The wood cap ends at woodFraction of the rim; the scan's bark edge must lie beyond it.
    const widest = Math.max(...rim.map(([x, z]) => Math.hypot(x - px, z - pz))) * h.woodFraction;
    // The shader starts fading the scan out at 92 % of its radius.
    expect(SCAN.end.cover * 0.92).toBeGreaterThan(widest);
    trunk.dispose();
  });

  it('maps the scan to real size: its shortest pith-to-bark distance lands at cover', () => {
    expect(manifest.end.minEdge * END_METRES).toBeCloseTo(SCAN.end.cover, 6);
    expect(END_METRES).toBeGreaterThan(0.5);
    expect(END_METRES).toBeLessThan(3);
  });

  it('tints each scan so its mean colour becomes the species mean colour', () => {
    const p = WOOD_PRESETS.wanza;
    const tint = scanTint(p, manifest.flat.mean, new Color());
    const target = speciesMean(p, new Color());
    expect(manifest.flat.mean[0]! * tint.r).toBeCloseTo(target.r, 6);
    expect(manifest.flat.mean[1]! * tint.g).toBeCloseTo(target.g, 6);
    expect(manifest.flat.mean[2]! * tint.b).toBeCloseTo(target.b, 6);
  });

  it('keeps a gap between the end-grain and long-grain facing ranges (procedural in between)', () => {
    expect(SCAN.flat.facing[1]).toBeLessThan(SCAN.end.facing[0]);
    expect(SCAN.flat.facing[0]).toBeLessThan(SCAN.flat.facing[1]);
    expect(SCAN.end.facing[0]).toBeLessThan(SCAN.end.facing[1]);
  });

  it('starts hidden until the textures load', () => {
    const u = createScanUniforms(WOOD_PRESETS.wanza);
    expect(u.uScanMix.value).toBe(0);
  });
});
