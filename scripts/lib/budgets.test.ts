import { describe, expect, it } from 'vitest';
import { checkBudgets, KB, type Budgets, type SceneReport } from './budgets';

const budgets: Budgets = {
  maxTextureSize: 2048,
  scenes: { forest: { maxKB: 4096 } },
  defaultSceneMaxKB: 100,
};

function report(
  scene: string,
  totalKB: number,
  textures: SceneReport['textures'] = [],
): SceneReport {
  return {
    scene,
    files: [],
    geometryBytes: totalKB * KB,
    textureBytes: 0,
    otherBytes: 0,
    totalBytes: totalKB * KB,
    textures,
  };
}

describe('checkBudgets', () => {
  it('passes within budget', () => {
    expect(checkBudgets([report('forest', 4096), report('city', 100)], budgets)).toEqual([]);
  });
  it('flags scenes over budget, using the default for unknown scenes', () => {
    const v = checkBudgets([report('forest', 4097), report('city', 101)], budgets);
    expect(v.map((x) => x.scene)).toEqual(['forest', 'city']);
  });
  it('flags oversized textures', () => {
    const v = checkBudgets(
      [report('forest', 10, [{ name: 'bark', width: 4096, height: 1024, bytes: 0 }])],
      budgets,
    );
    expect(v).toHaveLength(1);
    expect(v[0]!.message).toContain('bark');
  });
});
