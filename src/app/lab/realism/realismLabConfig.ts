/**
 * /lab/realism: one sequence, one splat and one scanned mesh side by side, under one grade, lens,
 * shutter and light. Every value of the lab lives here.
 */
export const REALISM_LAB = {
  /** Scroll length of the page, in viewport heights (scroll drives the clip and the orbit). */
  scrollHeights: 4,
  /** Panels left to right, each a third of the canvas. */
  panels: [
    {
      id: 'footage',
      title: 'Filmed footage',
      detail: 'Image sequence, scroll-scrubbed (AVIF)',
      credit: '“Close-Up Video of a Wood”, Monstera Production, Pexels licence',
    },
    {
      id: 'splat',
      title: 'Gaussian splat',
      detail: 'Spark .spz, baked from photogrammetry (not a capture)',
      credit: 'Tree Stump 01, Rob Tuytel, Poly Haven, CC0',
    },
    {
      id: 'mesh',
      title: 'Scanned mesh',
      detail: 'Photogrammetry glTF, real-time PBR',
      credit: 'Tree Stump 01, Rob Tuytel, Poly Haven, CC0',
    },
  ],
  sequence: 'wood-closeup',
  element: 'dust-falling',
  splat: 'tree_stump_01',
  mesh: '/models/lab/tree_stump_01.glb',
  hdri: '/hdri/lab/misty_pines_1k.hdr',
  /** The HDRI behind the subject, softened as a lens would at this focus. */
  backgroundBlurriness: 0.05,
  environmentIntensity: 1,
  camera: {
    /** Vertical field of view (degrees): about a 45 mm lens on full frame. */
    fov: 30,
    near: 0.05,
    far: 60,
    /** Orbit around the subject: radius and height (m), target, and the scroll sweep (rad). */
    radius: 5.2,
    height: 1.25,
    target: [0, 0.12, 0] as [number, number, number],
    sweep: [-0.45, 0.45] as [number, number],
    /** Aperture for the lab (shallower than the story default, so the lens is visible). */
    fStop: 2,
  },
  /** Dust elements in front of the subject (metres, in each 3D panel). */
  dust: [
    // Dust drifting in the light, not rain: dim, warm, slowed down.
    {
      position: [0.2, 0.6, 1.8] as [number, number, number],
      width: 2.4,
      intensity: 0.16,
      phase: 0,
      speed: 0.35,
      tint: [1, 0.93, 0.82] as [number, number, number],
    },
    {
      position: [-0.3, 0.4, -1.2] as [number, number, number],
      width: 4,
      intensity: 0.1,
      phase: 0.43,
      speed: 0.25,
      tint: [1, 0.93, 0.82] as [number, number, number],
    },
  ],
} as const;
