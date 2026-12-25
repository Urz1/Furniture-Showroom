/** Plain object written by DebugProbe (inside the Canvas) and read by the leva panel. */
export const debugStats = {
  fps: 0,
  calls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  /** Frames rendered since load (tests wait on this). */
  frames: 0,
  /** Workshop particle pools (set on mount, per tier) and sawdust thrown since load. */
  dustCount: 0,
  sawdustPool: 0,
  sawdustEmitted: 0,
  /** Filmed sawdust spray level (0..1) last frame: tests check it plays only while cutting. */
  sprayLevel: 0,
  /** Saw blade x offset (m) last frame: tests check it stops when scrolling stops. */
  bladeX: 0,
  /** Adaptive resolution: share of the tier's DPR in use (1 = full). */
  resolution: 1,
};
