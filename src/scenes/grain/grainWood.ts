/**
 * The one piece of wood the camera follows. The forest's cut end and the workshop plank both use
 * these uniforms (the same object), and both put their wood face at local y = 0 at GRAIN_SURFACE
 * with world-aligned axes, so the grain function sees identical inputs: identical pixels.
 * GrainDriver writes the animated values every frame.
 */
import { Vector3 } from 'three';
import { GRAIN_SURFACE } from '@/story/timeline';
import {
  createScanUniforms,
  createWoodUniforms,
  WOOD_PRESETS,
  type ScanUniforms,
  type WoodGrainParams,
  type WoodUniforms,
} from '@/three/materials/woodGrain';
import { GRAIN } from './config';

export const GRAIN_WOOD_PARAMS: WoodGrainParams = {
  ...WOOD_PRESETS[GRAIN.woodPreset],
  sliceRotation: 0,
  sliceOffset: 0,
  macroDetail: 0,
};

/**
 * The hero log carries the real scans (Realism.md): end grain on the cut, teak on the plank and
 * every part of the hero table (they spread these uniforms), the procedural grain in between.
 */
export const grainWoodUniforms: WoodUniforms & ScanUniforms = {
  ...createWoodUniforms(GRAIN_WOOD_PARAMS),
  ...createScanUniforms(GRAIN_WOOD_PARAMS),
};

/**
 * Where the hero wood's top face is (world space): GRAIN_SURFACE until the workshop moves the
 * plank (drop, explode, table). Macro detail, the dynamic near plane and the depth-of-field focus
 * all measure from here, so the oiled-grain macro on the finished table is as sharp as the dive.
 */
export const grainFocus = new Vector3(...GRAIN_SURFACE);
