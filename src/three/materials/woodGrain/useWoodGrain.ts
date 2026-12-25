'use client';

import { useEffect, useMemo } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { DEFAULT_WOOD_PRESET, WOOD_PRESETS, type WoodGrainParams } from './config';
import {
  applyWoodParams,
  createWoodGrainMaterial,
  syncWoodMaterial,
  type KerfUniforms,
  type WoodGrainMaterial,
  type WoodUniforms,
} from './material';
import { acquireScans, hasScans, type ScanUniforms } from './scans';

/**
 * Creates a wood grain material for the current quality tier and disposes it on unmount or when
 * the tier changes. Param changes only touch uniforms (no recompile). If the uniforms carry real
 * scans (createScanUniforms), the scan textures load for the tier and are released on unmount.
 */
export function useWoodGrain(
  params: WoodGrainParams,
  uniforms?: WoodUniforms,
  kerf?: KerfUniforms,
): WoodGrainMaterial {
  const tier = useAppStore((s) => s.tier);
  // Built from the default preset; the effect below applies the real params before the first
  // frame, so the shader is compiled once per tier/uniforms and never per param change.
  const material = useMemo(
    () =>
      createWoodGrainMaterial({ params: WOOD_PRESETS[DEFAULT_WOOD_PRESET], tier, uniforms, kerf }),
    [tier, uniforms, kerf],
  );

  useEffect(() => {
    applyWoodParams(material.userData.woodUniforms, params);
    syncWoodMaterial(material, params);
  }, [material, params]);

  // Logs with real scans hold the scan textures while any of their materials is mounted.
  const scanUniforms =
    uniforms && hasScans(uniforms) ? (uniforms as unknown as ScanUniforms) : null;
  useEffect(
    () => (scanUniforms ? acquireScans(scanUniforms, tier) : undefined),
    [scanUniforms, tier],
  );

  useEffect(() => () => material.dispose(), [material]);
  return material;
}
