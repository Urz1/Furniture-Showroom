import { z } from 'zod';

export const budgetsSchema = z.object({
  maxTextureSize: z.number().int().positive(),
  scenes: z.record(z.string(), z.object({ maxKB: z.number().positive() })),
  defaultSceneMaxKB: z.number().positive(),
});
export type Budgets = z.infer<typeof budgetsSchema>;

export interface TextureInfo {
  name: string;
  width: number;
  height: number;
  bytes: number;
}

export interface SceneReport {
  scene: string;
  files: { path: string; bytes: number }[];
  geometryBytes: number;
  textureBytes: number;
  otherBytes: number;
  totalBytes: number;
  textures: TextureInfo[];
}

export interface Violation {
  scene: string;
  message: string;
}

export const KB = 1024;

export function sceneBudgetKB(budgets: Budgets, scene: string): number {
  return budgets.scenes[scene]?.maxKB ?? budgets.defaultSceneMaxKB;
}

/** Pure budget check: returns every violation, empty when all scenes are within budget. */
export function checkBudgets(reports: SceneReport[], budgets: Budgets): Violation[] {
  const violations: Violation[] = [];
  for (const report of reports) {
    const maxKB = sceneBudgetKB(budgets, report.scene);
    const totalKB = report.totalBytes / KB;
    if (totalKB > maxKB) {
      violations.push({
        scene: report.scene,
        message: `total ${totalKB.toFixed(1)} KB exceeds budget ${maxKB} KB`,
      });
    }
    for (const tex of report.textures) {
      if (Math.max(tex.width, tex.height) > budgets.maxTextureSize) {
        violations.push({
          scene: report.scene,
          message: `texture "${tex.name}" is ${tex.width}x${tex.height}, max edge ${budgets.maxTextureSize}px`,
        });
      }
    }
  }
  return violations;
}

export function formatKB(bytes: number): string {
  return `${(bytes / KB).toFixed(1)} KB`;
}
