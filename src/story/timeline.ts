/**
 * THE story config. Every chapter range, camera keyframe, beat, override, timing and colour of the
 * story engine lives here. Progress values run 0..1 over the whole scroll.
 *
 * Tip: open /?debug, move the free camera, press "Capture from camera", then "Copy as TypeScript"
 * and paste the chapter's keyframes back into CAMERA_KEYFRAMES.
 */

export type Vec3 = [x: number, y: number, z: number];

/** Total scroll length of the story, in viewport heights. Each chapter gets (end - start) of it. */
export const SCROLL_LENGTH_VH = 2400;
/**
 * The same on touch screens (pointer: coarse), shorter: a thumb swipe moves the page far less
 * than a wheel or trackpad flick, so at the desktop length a phone needed some 45 swipes for the
 * story and every scene felt like work. At this length it is about 25, and each beat still gets a
 * swipe or two of its own. Progress, not pixels, drives everything, so no timing changes.
 */
export const SCROLL_LENGTH_VH_TOUCH = 1400;

export const CHAPTER_IDS = [
  'forest',
  'grain',
  'workshop',
  'tableReveal',
  'showroom',
  'city',
] as const;
export type ChapterId = (typeof CHAPTER_IDS)[number];

export interface Chapter {
  id: ChapterId;
  /** Shown on the progress line. */
  label: string;
  start: number;
  end: number;
}

/** Chapter ranges from CLAUDE.md (Story beats). Must tile 0..1 with no gaps (unit-tested). */
export const CHAPTERS: readonly Chapter[] = [
  { id: 'forest', label: 'Forest', start: 0, end: 0.18 },
  { id: 'grain', label: 'Grain', start: 0.18, end: 0.26 },
  { id: 'workshop', label: 'Workshop', start: 0.26, end: 0.55 },
  { id: 'tableReveal', label: 'Table', start: 0.55, end: 0.62 },
  { id: 'showroom', label: 'Showroom', start: 0.62, end: 0.88 },
  { id: 'city', label: 'City', start: 0.88, end: 1 },
];

/** Where "Skip the story" lands. */
export const SKIP_TARGET_CHAPTER: ChapterId = 'showroom';

export interface CameraKeyframe {
  chapter: ChapterId;
  /** Progress at which the camera passes exactly through this keyframe. Sorted ascending. */
  at: number;
  position: Vec3;
  lookAt: Vec3;
  /** Vertical field of view in degrees. */
  fov: number;
  /** Roll around the view axis in radians (positive = counter-clockwise). */
  roll: number;
}

/**
 * World position of the hero tree's cut face: the centre of its rings, on the trunk's bent axis
 * at FOREST.hero.cutHeight above the ground (src/scenes/forest). The workshop plank's top face is
 * placed exactly here too, with the same axes, so the grain on screen never jumps when the
 * workshop takes over (unit-tested against the forest and workshop layouts).
 */
export const GRAIN_SURFACE: Vec3 = [0.0402, 0.4642, -7.9963];

/** A point offset (m) from GRAIN_SURFACE, for keyframes around the cut face and the plank. */
function onSurface(dx: number, dy: number, dz: number): Vec3 {
  return [GRAIN_SURFACE[0] + dx, GRAIN_SURFACE[1] + dy, GRAIN_SURFACE[2] + dz];
}

/**
 * Camera path. Positions and look-at points are each joined by a centripetal Catmull-Rom spline.
 * The showroom walk is generated from the rooms and joined in by cameraPathStore; the city still
 * flies to the grey Stage 1 placeholder in PLACEHOLDERS.
 */
/** The oiled-grain macro's focus on the table top (workshop frame offset 2.02, -0.225, -0.31: the
 *  table centre line, on its top face). The 0.55 keyframe looks here and the showroom grows out of
 *  the wood from here (TABLE_HANDOVER). */
export const TABLE_MACRO_FOCUS: Vec3 = onSurface(2.02, -0.225, -0.31);

export const CAMERA_KEYFRAMES: readonly CameraKeyframe[] = [
  // Forest: walk down the curving path (src/scenes/forest/config.ts FOREST.path), easing into a
  // stop about 3 m in front of the hero tree at FOREST.hero. Keyframe spacing shrinks toward the
  // end (about 86, 65, then 20 m per unit progress), which is what makes the walk slow down.
  { chapter: 'forest', at: 0, position: [0.49, 1.68, 8], lookAt: [0.9, 1.55, 0], fov: 45, roll: 0 },
  {
    chapter: 'forest',
    at: 0.07,
    position: [0.9, 1.66, 2],
    lookAt: [0.6, 1.45, -6],
    fov: 44,
    roll: 0,
  },
  {
    chapter: 'forest',
    at: 0.12,
    position: [0.72, 1.62, -2.2],
    lookAt: [0.1, 1.3, -8],
    fov: 42,
    roll: 0,
  },
  {
    chapter: 'forest',
    at: 0.16,
    position: [0.44, 1.56, -4.8],
    lookAt: [0, 1.15, -8],
    fov: 40,
    roll: 0,
  },
  // Held just in front of the trunk, facing it: where the dive begins.
  {
    chapter: 'forest',
    at: 0.17,
    position: [0.4, 1.52, -5],
    lookAt: [0, 1.05, -8],
    fov: 38,
    roll: 0,
  },
  // Felling, implied: as the trunk above the cut dissolves, the camera lifts and looks down at
  // the stump's cut end (GRAIN_SURFACE).
  {
    chapter: 'grain',
    at: 0.185,
    position: onSurface(0.25, 0.85, 1.25),
    lookAt: onSurface(0, 0.05, 0),
    fov: 35,
    roll: 0,
  },
  // Dive: pushing down onto the rings, slightly oblique so the far edge falls out of focus.
  {
    chapter: 'grain',
    at: 0.2,
    position: onSurface(0.12, 0.32, 0.42),
    lookAt: onSurface(0.03, 0, 0.02),
    fov: 32,
    roll: 0,
  },
  // Macro: about 7 cm above the wood, then a slow glide across it, rising (the grain tunnel).
  // The glide stays inside both the disc and the plank (GRAIN.macroPatch), where the hand-over
  // happens.
  {
    chapter: 'grain',
    at: 0.215,
    position: onSurface(0.075, 0.07, 0.05),
    lookAt: onSurface(0.06, 0, -0.01),
    fov: 30,
    roll: 0,
  },
  {
    chapter: 'grain',
    at: 0.235,
    // Rises from the 7 cm macro to ~10 cm, then ~15 cm at 0.25: the real flat-sawn photo and the
    // plank's board texture stay near 1:1 pixels there (they blur below ~12 cm of wood on screen).
    // Same 45 degree look as before.
    position: onSurface(0.07, 0.1, 0.063),
    lookAt: onSurface(0.06, 0, -0.035),
    fov: 29,
    roll: 0.03,
  },
  {
    chapter: 'grain',
    at: 0.25,
    position: onSurface(0.066, 0.15, 0.088),
    lookAt: onSurface(0.06, 0, -0.065),
    fov: 29,
    roll: 0.04,
  },
  // Pull back: the grain turns out to be the top of a plank lying on the bench.
  {
    chapter: 'workshop',
    at: 0.27,
    position: onSurface(0.13, 0.3, 0.2),
    lookAt: onSurface(0.05, 0, -0.12),
    fov: 34,
    roll: 0.02,
  },
  // Workshop (Stages 5-6). It shares the forest's spot: the plank's top face IS GRAIN_SURFACE at
  // the hand-over, so these keyframes sit around it (onSurface offsets = the workshop frame). The
  // cut line is layout.ts CUT_Z (+0.7 m: it trims the plank to the table's length). The table
  // stands at WORKSHOP.table.centreX (+2.0), centred on the long piece (z -0.3); its top is at
  // layout.ts TABLE_TOP_Y (-0.225). workshop.test.ts checks these against the workshop config.
  // Plank settles, clamps tighten: a three-quarter view down the board.
  {
    chapter: 'workshop',
    at: 0.3,
    position: onSurface(0.7, 0.75, 1.3),
    lookAt: onSurface(0, -0.05, 0.1),
    fov: 38,
    roll: 0,
  },
  // The saw enters from +x: low over the cut line, the blade face-on, its motor behind it.
  {
    chapter: 'workshop',
    at: 0.335,
    position: onSurface(0.5, 0.3, 1.52),
    lookAt: onSurface(0.04, -0.05, 0.7),
    fov: 30,
    roll: 0,
  },
  // Following the blade across the board.
  {
    chapter: 'workshop',
    at: 0.37,
    position: onSurface(-0.4, 0.3, 1.52),
    lookAt: onSurface(-0.08, -0.05, 0.7),
    fov: 30,
    roll: 0,
  },
  // The cut is through: step back to see the bench and the wall of tools.
  {
    chapter: 'workshop',
    at: 0.4,
    position: onSurface(-0.85, 0.75, 1.75),
    lookAt: onSurface(0, -0.1, 0.4),
    fov: 38,
    roll: 0,
  },
  // The long piece lifts off the bench and the other parts gather: swing round to the front.
  {
    chapter: 'workshop',
    at: 0.42,
    position: onSurface(2.0, 1.2, 3.8),
    lookAt: onSurface(1.2, -0.15, -0.3),
    fov: 38,
    roll: 0,
  },
  // Exploded view, the default angle for orbiting. The rail holds almost still through the hold
  // (a 12 cm dolly, so the spline never sees two identical points).
  {
    chapter: 'workshop',
    at: 0.44,
    position: onSurface(6.0, 1.35, 1.5),
    lookAt: onSurface(2.0, -0.2, -0.3),
    fov: 36,
    roll: 0,
  },
  {
    chapter: 'workshop',
    at: 0.488,
    position: onSurface(5.88, 1.31, 1.46),
    lookAt: onSurface(2.0, -0.2, -0.3),
    fov: 36,
    roll: 0,
  },
  // Assembled: legs, aprons, top have seated.
  {
    chapter: 'workshop',
    at: 0.515,
    position: onSurface(4.4, 0.6, 1.2),
    lookAt: onSurface(2.0, -0.4, -0.3),
    fov: 34,
    roll: 0,
  },
  // The cloth wipes along the grain: closer over the top.
  {
    chapter: 'workshop',
    at: 0.535,
    position: onSurface(2.8, 0.2, 0.55),
    lookAt: onSurface(2.0, -0.225, -0.35),
    fov: 32,
    roll: 0,
  },
  // Macro on the oiled grain, framed for the table reveal (Stage 7).
  {
    chapter: 'workshop',
    at: 0.55,
    position: onSurface(2.02, -0.18, -0.25),
    lookAt: TABLE_MACRO_FOCUS,
    fov: 29,
    roll: 0.02,
  },
  // Table reveal (Stage 7): one long eased pull back off the oiled top. While the camera is still
  // on the grain the showroom grows out of the wood (TABLE_HANDOVER); it rises over the table's
  // end and settles on the composed frame of the dining room at 0.625.
  {
    chapter: 'tableReveal',
    at: 0.575,
    position: onSurface(2.12, -0.02, 0.32),
    lookAt: onSurface(2.0, -0.26, -0.36),
    fov: 32,
    roll: 0.008,
  },
  {
    chapter: 'tableReveal',
    at: 0.6,
    position: onSurface(3.1, 0.3, 1.75),
    lookAt: onSurface(1.85, -0.42, -0.5),
    fov: 36,
    roll: 0,
  },
  // The reveal's composed end frame: the first showroom frame (the poster). The camera ends where
  // the dining room's photo was taken, at the photographer's height (a 360 photo is only exact
  // from there: SHOWROOM.kits.dining.photo, centre 1.7, 2.2 from the table, 1.5 m up).
  {
    chapter: 'showroom',
    at: 0.625,
    position: onSurface(3.7, 0.515, 1.9),
    lookAt: onSurface(1.7, -0.5, -1.1),
    fov: 44,
    roll: 0,
  },
  // Showroom: the walk from room to room is generated from the rooms (one per branch, see
  // src/scenes/showroom/walk.ts) and joined in between here and the city by cameraPathStore.
  // City: the rise through the last room's ceiling and the climb over the map are generated
  // from the rooms and branches (src/scenes/city/frame.ts) and joined in by cameraPathStore.
];

export interface Range {
  start: number;
  end: number;
}

/**
 * Named beats. The master timeline tweens storyState.beats[name] from 0 to 1 over each range, so
 * scenes can read e.g. beats.saw without knowing scroll positions.
 */
export const BEATS = {
  forestWalk: { start: 0, end: 0.14 },
  forestSlow: { start: 0.12, end: 0.16 },
  diveIntoRings: { start: 0.15, end: 0.18 },
  grainTurn: { start: 0.18, end: 0.26 },
  plankDrop: { start: 0.26, end: 0.3 },
  clamp: { start: 0.295, end: 0.31 },
  saw: { start: 0.31, end: 0.38 },
  // Stage 6: the exploded table rises (0.40-0.44), hangs still for orbiting until lockJoints,
  // assembles (legs, aprons, top) and is oiled.
  explode: { start: 0.4, end: 0.44 },
  lockJoints: { start: 0.488, end: 0.515 },
  oilPass: { start: 0.515, end: 0.545 },
  tableReveal: { start: 0.55, end: 0.62 },
  roomWalk: { start: 0.62, end: 0.88 },
  riseToCity: { start: 0.88, end: 0.95 },
  finale: { start: 0.95, end: 1 },
} as const satisfies Record<string, Range>;
export type BeatId = keyof typeof BEATS;

/**
 * When each story line (text in src/content/copy.ts, keyed by beat) is on screen.
 * Lines fade over STORY_LINE_FADE; a line starting at 0 or ending at 1 skips that fade.
 */
export const STORY_LINES = {
  // Starts just after 0 so it fades in as the dawn light comes up, instead of being there at once.
  forestIntro: { start: 0.012, end: 0.07 },
  // Ends before the felling, so only one line belongs to the dive (0.16-0.30).
  forestRings: { start: 0.12, end: 0.165 },
  grainTurn: { start: 0.2, end: 0.25 },
  workshopSaw: { start: 0.3, end: 0.38 },
  workshopJoin: { start: 0.448, end: 0.51 },
  workshopOil: { start: 0.515, end: 0.55 },
  tableReveal: { start: 0.57, end: 0.62 },
  showroomWalk: { start: 0.645, end: 0.7 },
  cityClose: { start: 0.94, end: 1 },
} as const satisfies Record<string, Range>;
export type StoryLineId = keyof typeof STORY_LINES;

/**
 * The opening (src/ui/StoryOpening.tsx): the welcome and how to begin, on screen from the first
 * paint (over the poster), fading out as the walk starts and before the first story line comes in.
 */
export const OPENING = { start: 0, end: 0.012 } as const satisfies Range;

/**
 * "Continue" (src/ui/ContinueButton.tsx, touch screens): one tap glides the story on to its next
 * rest point, so a phone visitor can follow the story without swiping through every beat. Each
 * stop is where its beat reads best (line fully in, the motion at its clearest); the showroom's
 * room stops (WALK_STOPS) are added by the scroll engine.
 */
export const CONTINUE = {
  stops: [
    0.04, // forest: walking in, the first line in full
    0.145, // slowing at the hero tree, "rings" line
    0.225, // inside the grain, the slice turning
    0.345, // the saw mid-cut
    0.455, // the exploded table, hanging for orbiting
    0.505, // the joints locked
    0.535, // the cloth passing over the top
    0.6, // the table in the showroom
    0.925, // rising over the city
    0.975, // the closing line over the map
  ],
  /** Glide time per 0.1 of progress (s), and its bounds: far stops take longer, never sluggish. */
  secondsPerTenth: 2.2,
  minSeconds: 1.1,
  maxSeconds: 3.2,
  /** A stop closer than this ahead counts as reached (so a tap never does nothing). */
  epsilon: 0.004,
} as const;

/** Progress over which a story line fades in or out. */
export const STORY_LINE_FADE = 0.012;

export type CameraOverride =
  | {
      id: string;
      kind: 'orbit';
      start: number;
      end: number;
      /** Progress over which the override blends in (after start) and out (before end). */
      blend: number;
      /** Max drag rotation around the look-at point, radians. */
      maxYaw: number;
      maxPitch: number;
      /** Radians per pixel of pointer drag. */
      dragSpeed: number;
    }
  | {
      id: string;
      kind: 'track';
      start: number;
      end: number;
      blend: number;
      /** Path the camera follows instead, sampled by progress within [start, end]. */
      positions: Vec3[];
      lookAts: Vec3[];
    };

export const CAMERA_OVERRIDES: readonly CameraOverride[] = [
  // Exploded view: the user can drag to orbit the floating parts.
  {
    id: 'explodedOrbit',
    kind: 'orbit',
    // The hold between the explode and the assembly: the parts hang still.
    start: BEATS.explode.end - 0.004,
    end: BEATS.lockJoints.start + 0.002,
    blend: 0.006,
    maxYaw: Math.PI / 3,
    maxPitch: Math.PI / 8,
    dragSpeed: 0.005,
  },
];

/**
 * The showroom walk (Stage 8): the scroll turns sideways and the camera walks from room to room
 * through the doorways, one room per branch. Each room has a stop, where the camera holds on its
 * best view (and the scroll softly snaps); between stops it walks through the doorway. Stops are
 * spread evenly over [firstStop, lastStop] for however many rooms there are.
 */
export const ROOM_WALK = {
  /** The first room's stop and the last room's (progress). The first room's view is already on
   *  screen from the reveal end frame (0.625); the last holds until the city chapter. */
  firstStop: 0.64,
  lastStop: 0.866,
  /** Half-width of each stop's hold (progress), as a share of the distance between stops. */
  hold: 0.18,
  /** Soft snap to the nearest stop when the visitor stops scrolling inside the walk. */
  snap: {
    /** Quiet time (ms) after the last scroll movement before snapping. */
    idleMs: 220,
    /** Snap glide duration (s) per 0.01 of progress it covers, and its cap. */
    secondsPerHundredth: 0.55,
    maxSeconds: 1.6,
    /** Closer than this (progress) counts as already there: no snap. */
    epsilon: 0.0004,
    /**
     * Share of the distance between stops past which a scroll away from the room it rested at
     * carries on to the next room in that direction (or, past the first or last room, leaves the
     * walk) instead of gliding back. A phone swipe moves about a third of a room: snapping to the
     * nearest stop pulled every swipe back, and the walk felt stuck.
     */
    commit: 0.12,
    /** A move of more than this share of a room gap in one frame is a jump (a chapter click, a
     *  deep link), not a swipe: it settles on the nearest room instead of paging. */
    jumpShare: 0.5,
  },
  /** When the room overlay (branch name, area, link) is on screen. */
  overlay: { start: 0.632, end: 0.878 },
} as const;

/** Camera rig feel. */
export const RIG = {
  /** Seconds for the camera to cover ~most of the gap to its target. Higher = heavier. */
  positionSmoothTime: 0.45,
  lookAtSmoothTime: 0.35,
  fovSmoothTime: 0.5,
  rollSmoothTime: 0.5,
  /** Orbit drag offset damping, and how fast it returns to centre when released. */
  orbitSmoothTime: 0.25,
  /** A progress change per frame above this counts as scrolling: an orbit returns to the rail. */
  orbitReturnOnScroll: 0.00005,
  /** Multiplier on all smooth times under prefers-reduced-motion. */
  reducedMotionSmoothScale: 0.15,
  /** Frame delta clamp (s) so a background tab does not make the camera lurch. */
  maxDelta: 1 / 20,
  /** Below this distance (world units) the camera counts as settled. */
  settleEpsilon: 0.002,
  /**
   * Breathing sway while walking in the forest, added after damping (so "settled" ignores it).
   * Fades out as beats.forestSlow completes; off under prefers-reduced-motion.
   */
  sway: {
    /** Position amplitude (m) side to side and up and down. */
    amplitude: [0.008, 0.012] as const,
    /** Look-at amplitude (m) side to side, so the gaze drifts a touch too. */
    lookAmplitude: 0.02,
    /** Breathing rate (Hz) for the vertical sway; horizontal runs at half of it, like a gait. */
    frequency: 0.2,
  },
} as const;

/** Lenis smooth scroll feel. */
export const SCROLL = {
  /** Lenis lerp per frame (0..1). Lower = smoother and slower. */
  lerp: 0.085,
  wheelMultiplier: 0.9,
  touchMultiplier: 1.4,
  /** Smooth scroll duration (s) when clicking a neighbouring chapter label. */
  chapterScrollDuration: 2.2,
  /** Veil fade (ms) for long jumps such as "Skip the story". */
  veilFadeMs: 450,
} as const;

/** Grey placeholder boxes standing in for each scene until real scenes land. */
export const PLACEHOLDERS = {
  forest: { position: [0, 1.5, -10] as Vec3, size: [0.9, 3, 0.9] as Vec3, color: '#7a7a7a' },
} as const;

/**
 * Atmosphere along the story: clear colour, exponential fog and how much of the grey placeholder
 * lighting is on. Values blend linearly between keys (src/story/atmosphere.ts). The colour story is
 * cold blue-green at dawn, warming later; chapters without a real scene yet keep the Stage 1 look
 * (no fog, placeholder lights on).
 */
export interface AtmosphereKey {
  at: number;
  /** Clear colour behind everything. */
  background: string;
  fog: string;
  /** FogExp2 density per metre; 0 = no fog. */
  fogDensity: number;
  /** 0..1 strength of PLACEHOLDER_LIGHTS and the grey ground (1 = Stage 1 look). */
  placeholder: number;
}

export const ATMOSPHERE: readonly AtmosphereKey[] = [
  // Forest before first light: near-black green, thick fog hides the end of the world.
  { at: 0, background: '#081010', fog: '#111b1a', fogDensity: 0.07, placeholder: 0 },
  // Light comes up as we walk: fog lifts a little and turns a paler cold blue-green.
  { at: 0.12, background: '#0f1918', fog: '#1d2b2a', fogDensity: 0.06, placeholder: 0 },
  // The forest keeps its fog through the dive (at macro distance it adds nothing), so the
  // surroundings never clear and show the end of the forest.
  { at: 0.25, background: '#0f1918', fog: '#1d2b2a', fogDensity: 0.06, placeholder: 0 },
  // Workshop: warm, dark air; tungsten light carries the scene (src/scenes/workshop).
  { at: 0.3, background: '#1b130d', fog: '#2a1d13', fogDensity: 0.035, placeholder: 0 },
  { at: 0.55, background: '#1b130d', fog: '#2a1d13', fogDensity: 0.035, placeholder: 0 },
  // Showroom: clear daylight air (the room grows in over the table hand-over, 0.556-0.602).
  { at: 0.59, background: '#d9d3c9', fog: '#d9d3c9', fogDensity: 0, placeholder: 0 },
  { at: 0.88, background: '#d9d3c9', fog: '#d9d3c9', fogDensity: 0, placeholder: 0 },
  // Still in the last room until the camera reaches the ceiling (CITY_HANDOVER)...
  { at: 0.893, background: '#d9d3c9', fog: '#d9d3c9', fogDensity: 0, placeholder: 0 },
  // ...then dusk over the city: blue air, a gentle fog that softens the far districts (density
  // per scene unit; the map is a 1:200 model, src/scenes/city/config.ts).
  // The closing overview stands ~40 units back to frame every branch: at 0.006 the far districts
  // soften without the street grid of central Addis (real OSM data) fading out.
  { at: 0.903, background: '#1a2232', fog: '#243049', fogDensity: 0.02, placeholder: 0 },
  { at: 1, background: '#141b29', fog: '#1f2942', fogDensity: 0.006, placeholder: 0 },
];

/**
 * Stage 4, the dive into the rings (0.16-0.30). Each range drives one 0..1 value in
 * storyState.scenes.grain (master timeline, ease none); src/scenes/grain eases and applies them.
 */
export const GRAIN_TIMING = {
  /** The trunk above the cut dissolves into the mist, top first: the felling, implied. */
  fell: { start: 0.172, end: 0.19 },
  /** Depth of field on the macro shots (high tier): in during the dive, out on the pull back. */
  dofIn: { start: 0.18, end: 0.205 },
  dofOut: { start: 0.26, end: 0.29 },
  /** The slice turns from end grain (rings) to plank grain. */
  slice: { start: 0.205, end: 0.245 },
  /** The slice plane drifts off the pith, so the rings flow sideways like a tunnel. */
  drift: { start: 0.205, end: 0.25 },
  /** The forest's dawn light dims to its macro floor as we near the wood. */
  forestDim: { start: 0.185, end: 0.215 },
  /** The shared macro light (both worlds) fades in on the dive, out on the pull back. */
  macroIn: { start: 0.185, end: 0.215 },
  macroOut: { start: 0.262, end: 0.3 },
  /** Macro light colour: dawn blue -> tungsten amber. */
  warmth: { start: 0.205, end: 0.25 },
  /** Workshop's own tungsten light comes up on the pull back. */
  workshopLight: { start: 0.246, end: 0.29 },
  /** Depth of field again for the macro on the oiled table top (Stage 6 end, Stage 7 start). */
  oilDofIn: { start: 0.538, end: 0.55 },
  oilDofOut: { start: 0.556, end: 0.575 },
} as const satisfies Record<string, Range>;

/**
 * The real forest and dive (src/scenes/forest/plates): when each real image takes over. The walk
 * frame follows the distance walked along the camera path, so the footage slows where the camera
 * path does; the rings-to-plank switch uses GRAIN_TIMING.slice.
 */
export const PLATE_TIMING = {
  /** The filmed walk, scrubbed by distance along the camera path (to its hold at the tree). */
  walk: { start: 0, end: 0.17 },
  /** Slow push-in on the hero pine (the walk's last frame), taking over as the walk stops. */
  push: { start: 0.162, end: 0.188 },
  /**
   * A film dissolve from the pine to the real cut end, timed for when the camera, tilting down,
   * already frames the cut end well.
   */
  cut: { start: 0.174, end: 0.196 },
  /** Mist and shafts thin out as the camera nears the wood. */
  mistOut: { start: 0.178, end: 0.2 },
  /** The board photo on the plank fades back to the plank's own scan on the pull-back. */
  decalOut: { start: 0.262, end: 0.3 },
} as const satisfies Record<string, Range>;

/**
 * The hand-over window: the only progress range that renders both the forest and the workshop.
 * The frame is all grain here (camera 10-15 cm above the wood); the grain lines wipe one world
 * into the other (src/three/post). Low tier uses a shorter, softer crossfade.
 */
export const HANDOVER = {
  high: { start: 0.236, end: 0.25 },
  low: { start: 0.24, end: 0.248 },
} as const satisfies Record<string, Range>;

/**
 * Workshop -> showroom hand-over (Stage 7): while the camera is still on the oiled-grain macro and
 * starting to pull back, both worlds render and the showroom grows out of the table top along its
 * grain (high/medium), or a plain crossfade on the macro frame (low). The hero table itself is in
 * both worlds, so it never changes; only its light and surroundings do.
 */
export const TABLE_HANDOVER = {
  high: { start: 0.556, end: 0.602 },
  low: { start: 0.553, end: 0.561 },
} as const satisfies Record<string, Range>;

/**
 * Showroom -> city hand-over (Stage 10): as the camera passes through the last room's ceiling
 * (CITY.rise.cross) the frame washes to a soft warm white and opens onto the city at dusk. Both
 * worlds render only inside this window; same on every tier (it is cheap).
 */
export const CITY_HANDOVER = {
  high: { start: 0.893, end: 0.903 },
  low: { start: 0.893, end: 0.903 },
} as const satisfies Record<string, Range>;

/**
 * Portrait fit (Stage 10): the closing city overview must show every branch on a tall phone too.
 * The overview is framed for `wideAspect` screens; the city works out the narrowest aspect that
 * still frames every branch (src/scenes/city/frame.ts, CITY_OVERVIEW_ASPECT). On narrower
 * screens, across `range`, the lens first widens (up to `maxFov`), then the camera backs away
 * from its look-at point, until the horizontal view is enough again. Other chapters crop.
 */
export const PORTRAIT_FIT = {
  range: { start: 0.9, end: 0.95 },
  wideAspect: 1.6,
  maxFov: 58,
  /**
   * The exploded diagram too: on a phone held upright the floating table ran off both sides
   * (legs and the "leg" label cut). From the explode to the joints locking, eased in and out over
   * `blend`, the shot widens to show what a screen of `designAspect` shows.
   */
  diagram: {
    start: BEATS.explode.start,
    end: BEATS.lockJoints.end,
    blend: 0.03,
    designAspect: 1.3,
    maxFov: 62,
  },
} as const;

/** When the overlay UI turns near-black (light showroom behind it); off-white otherwise. */
export const UI_TONE_LIGHT: Range = { start: 0.59, end: 0.885 };

/** Scene lighting placeholder until per-scene light setups exist. */
export const PLACEHOLDER_LIGHTS = {
  ambient: 0.6,
  sun: { intensity: 1.4, position: [5, 10, 4] as Vec3 },
  /** Clear colour shared with the poster. */
  background: '#0e1615',
  ground: { color: '#2a2f2e', size: 400 },
} as const;
