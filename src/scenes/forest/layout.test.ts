import { describe, expect, it } from 'vitest';
import { FOREST, FOREST_TIERS } from './config';
import {
  CORRIDOR,
  createRandom,
  distanceToCorridor,
  groundHeight,
  pathX,
  placeCards,
  placeMist,
  placeTrees,
} from './layout';

describe('forest layout', () => {
  it('is deterministic: the same forest on every load', () => {
    expect(placeTrees(FOREST_TIERS.high)).toEqual(placeTrees(FOREST_TIERS.high));
    expect(placeCards(FOREST_TIERS.high)).toEqual(placeCards(FOREST_TIERS.high));
    const a = createRandom(42);
    const b = createRandom(42);
    for (let i = 0; i < 5; i++) expect(a()).toBe(b());
  });

  it('keeps the camera corridor and the hero clearing free of trunks', () => {
    for (const t of placeTrees(FOREST_TIERS.high)) {
      expect(distanceToCorridor(t.x, t.z)).toBeGreaterThanOrEqual(FOREST.path.clearance + t.radius);
      expect(Math.hypot(t.x - FOREST.hero.x, t.z - FOREST.hero.z)).toBeGreaterThanOrEqual(
        FOREST.hero.clearRadius,
      );
    }
  });

  it('path ends at the hero tree and the corridor starts behind the first camera pose', () => {
    expect(pathX(FOREST.hero.z)).toBeCloseTo(FOREST.hero.x);
    expect(CORRIDOR[0]![1]).toBe(FOREST.trees.z[1]);
  });

  it('lower tiers draw fewer trees, keeping the nearest ones', () => {
    const high = placeTrees(FOREST_TIERS.high);
    const low = placeTrees(FOREST_TIERS.low);
    expect(low.length).toBe(Math.round(high.length * FOREST_TIERS.low.treeFraction));
    const near = (ts: typeof high) =>
      ts.reduce((s, t) => s + distanceToCorridor(t.x, t.z), 0) / ts.length;
    expect(near(low)).toBeLessThan(near(high));
  });

  it('trunks stand on the floor and the path is pressed into it', () => {
    for (const t of placeTrees(FOREST_TIERS.low)) expect(t.y).toBe(groundHeight(t.x, t.z));
    const z = -2;
    const onPath = groundHeight(pathX(z), z);
    const beside = groundHeight(pathX(z) + 0.001, z);
    expect(Math.abs(onPath - beside)).toBeLessThan(0.01);
  });

  it('mist never sits with its dense centre in the floor', () => {
    for (const m of placeMist(50))
      expect(m.y - groundHeight(m.x, m.z)).toBeGreaterThanOrEqual(
        m.size * FOREST.mist.minLift - 1e-9,
      );
  });
});
