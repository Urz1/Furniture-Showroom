import type { Vector3Tuple } from 'three';

/** Lab staging. Units are metres, matching wood space. */
export const LAB = {
  background: '#1c1b19',
  ground: { color: '#3a3936', size: 8 },
  /** Objects: same material, so one slider changes all of them. */
  disc: { position: [-0.95, 0.27, -0.15] as Vector3Tuple, radius: 0.25, thickness: 0.04 },
  sphere: { position: [-0.3, 0.18, -0.2] as Vector3Tuple, radius: 0.18 },
  cube: { position: [0.3, 0.15, -0.2] as Vector3Tuple, size: 0.3 },
  /** Plank: long along object Z (the grain axis at sliceRotation 1), turned to lie along world X. */
  plank: { position: [0.15, 0.02, 0.45] as Vector3Tuple, size: [0.25, 0.04, 1.6] as Vector3Tuple },
  key: { position: [2.5, 3, 2] as Vector3Tuple, intensity: 2.2, color: '#fff2e0' },
  /** Seconds for one sliceRotation / oil animation cycle (0 -> 1 -> 0). */
  animatePeriod: 8,
  cameras: {
    far: {
      position: [0, 1.05, 2.3] as Vector3Tuple,
      target: [0, 0.15, 0] as Vector3Tuple,
      fov: 40,
    },
    hero: {
      position: [-0.35, 0.75, 1.35] as Vector3Tuple,
      target: [-0.3, 0.12, 0.1] as Vector3Tuple,
      fov: 40,
    },
    cm30: {
      position: [0.12, 0.3, 0.7] as Vector3Tuple,
      target: [0.1, 0.04, 0.45] as Vector3Tuple,
      fov: 40,
    },
    cm2: {
      position: [0.1, 0.058, 0.462] as Vector3Tuple,
      target: [0.1, 0.04, 0.45] as Vector3Tuple,
      fov: 40,
    },
  },
} as const;

export type LabCamera = keyof typeof LAB.cameras;
