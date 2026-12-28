/**
 * Workshop config (Stage 5, progress 0.26-0.42). Every number the workshop uses lives here.
 * The workshop shares the forest's spot in space: at the hand-over the plank's top face IS
 * GRAIN_SURFACE (src/story/timeline.ts), with the same axes. Offsets below are metres from
 * GRAIN_SURFACE (x right, y up, z toward the camera's start); the camera mostly looks toward -z.
 */
import type { Tier } from '@/three/quality/tiers';

export const WORKSHOP = {
  /** The plank. Its long axis is z, the log's axis once the slice has turned (plank grain). */
  plank: {
    /** Width (x), thickness (y), length (z), m. */
    size: [0.32, 0.045, 2.1] as const,
    /** Plank centre offset (m) along z, so the macro patch sits mid-board. */
    offsetZ: -0.25,
    /** Gap (m) between plank and bench at the hand-over; it settles down onto the bench after. */
    drop: 0.06,
    /** Share of BEATS.plankDrop spent lowering it (a weighted ease); it then rests, no bounce. */
    lower: 0.7,
  },

  /** Eased edges (m): a planed board's arrises are never razor sharp. Sawn ends stay crisp.
   *  Segments per rounded edge. */
  bevel: { plank: 0.0025, part: 0.002, bench: 0.004, segments: 3 },

  /** Workbench: a thick top on four legs with stretchers. */
  bench: {
    /** Top: width (x), thickness (y), length (z). Its top surface is under the dropped plank. */
    top: [0.78, 0.08, 2.5] as const,
    /** Total height (m) from floor to bench top. */
    height: 0.88,
    /** Leg cross-section (m) and inset from the top's edges. */
    leg: 0.09,
    legInset: 0.07,
    /** Stretcher height above the floor (m) and thickness. */
    stretcherHeight: 0.18,
    stretcher: 0.05,
    /** Bench centre z offset, under the plank. */
    offsetZ: -0.25,
    /** The bench's own wood: worn oak, its own virtual log (seed). */
    woodPreset: 'oak' as const,
    woodSeed: 41.7,
    /** A dull, used surface. */
    roughness: 0.78,
  },

  /** Two F-clamps holding the plank, tightening on BEATS.clamp. */
  clamps: {
    /** z offsets along the plank (m): both behind the cut line (cutZ), so they hold the board
     *  that stays, and out of the camera's way down the board. */
    z: [-1.0, -0.12] as const,
    /** x offset (m): on the far edge of the plank. */
    x: -0.13,
    /** How far (m) the upper jaw travels down as it tightens. */
    travel: 0.035,
    /** Handle turns (radians) while tightening. */
    turns: Math.PI * 3,
    bar: [0.018, 0.34, 0.01] as const,
    jaw: [0.05, 0.022, 0.05] as const,
    handle: { radius: 0.014, length: 0.09 },
    steel: '#5a5f64',
    /** Painted steel: half metallic so it reads in the warm light. */
    metalness: 0.5,
    roughness: 0.5,
    handleColour: '#8a2a1a',
  },

  /** The saw: a circular blade in a housing, riding a guide rail across the plank. */
  saw: {
    /** The blade's x travel from start to end (over BEATS.saw). The cut line itself is derived
     *  (layout.ts CUT_Z): it trims the plank to the hero table's length. */
    travel: [0.32, -0.32] as const,
    /** Kerf half-width (m): the gap the blade leaves. */
    kerfHalf: 0.0016,
    blade: {
      radius: 0.085,
      thickness: 0.002,
      teeth: 36,
      colour: '#c4c7cb',
      /** Brushed steel: partly metallic so it also catches the warm diffuse light. */
      metalness: 0.65,
      roughness: 0.4,
    },
    /** Housing above the blade: width (x), height, depth (z). */
    housing: [0.2, 0.09, 0.12] as const,
    housingColour: '#46596a',
    /** Rounded housing edges (m). */
    housingRadius: 0.014,
    housingMetalness: 0.3,
    housingRoughness: 0.45,
    /** Gap (m) between the blade and the housing, which sits on the far side (-z) of the blade
     *  so the camera sees the teeth. */
    housingGap: 0.006,
    /** Guide rail along the cut line, sitting on the plank. */
    rail: [0.9, 0.012, 0.06] as const,
    railColour: '#8c9196',
    /** Gap (m) from the cut line to the rail, which runs on the far side so the kerf shows. */
    railGap: 0.012,
    /** Blade spin (radians) per metre of travel: it turns as you scroll it. */
    spinPerMetre: 260,
    /** Height (m) of the saw above the plank top while parked, before and after the cut. */
    lift: 0.05,
  },

  /**
   * The set: a real carpentry shop (Poly Haven carpentry_shop_02, a captured 360 photo), projected
   * onto a ground plane and a dome around the bench (three's GroundedSkybox), and the same photo as
   * the workshop's reflections and image-based light. Built by scripts/build-workshop-set.ts, which
   * turns it, grades it warm and bakes the renderer's AgX curve into the backdrop.
   */
  set: {
    /** Backdrop width (px) per tier: public/textures/workshop/set-<width>.avif. */
    widths: { low: 2048, medium: 2048, high: 4096 },
    /** Light copy (linear Radiance HDR). */
    light: '/hdri/workshop/shop-1k.hdr',
    /** Height (m) of the photographer's camera above the shop floor: sets the floor's scale. */
    height: 1.45,
    /** Dome radius (m): about the shop's real size, so its walls and shelves sit at roughly their
     *  true distance (parallax reads right); the camera's whole workshop path stays inside it. */
    radius: 5.5,
    /** Where (x, z offsets) the photo was taken from: between the bench and the table's floor. */
    centre: [1.8, 0.6] as const,
    /** Backdrop brightness: kept while hidden behind the hand-over, and once in view. */
    exposure: { hidden: 0.15, shown: 1 },
    /** Share of the backdrop kept once the parts explode (it sinks with the bench light). */
    dim: 0.55,
    /** Image-based light from the photo (environment intensity), once the workshop is in view;
     *  0 during the grain hand-over, so the plank there matches the dive's photo exactly. */
    envIntensity: 0.4,
    /** The shop's own floor laid over the dome's: metres per repeat of the reprojected square
     *  (public/textures/workshop/floor.avif; its side in scripts/build-workshop-set.ts). */
    floor: { metres: 0.8 },
    /** Shadow catcher on the photo's floor: how dark live shadows fall on it. */
    shadowOpacity: 0.55,
  },

  /**
   * Contact shadows where wood meets wood or floor (soft dark blobs: the stand-in for baked AO).
   * Bench and table legs sit on the photo's floor; the plank and offcut on the bench top.
   */
  contacts: {
    /** Under each bench leg / table leg: blob size as a multiple of the leg's cross-section. */
    legScale: 3.2,
    legOpacity: 0.6,
    /** Under the whole bench and the assembled table: footprint multiple and opacity. */
    footprintScale: 1.25,
    footprintOpacity: 0.35,
    /** Under the plank and offcut on the bench: extra width (m) each side, and opacity. */
    plankBleed: 0.012,
    plankOpacity: 0.7,
  },

  /**
   * Filmed elements, shot on black and added as light (src/three/realism/sequence): the sawdust is
   * a real powder burst (Pexels 3045163), the floating dust real falling motes (Pexels 9665237).
   */
  elements: {
    spray: {
      id: 'sawdust-spray',
      /** Plane width (m) at the blade; height follows the clip (16:9). */
      width: 0.42,
      /** The clip's left edge sits this far (share of the width) behind the emission point. */
      anchor: 0.08,
      /** Lift (m) of the plane's centre above the plank top. */
      lift: 0.05,
      /** Saw-beat progress per second that counts as full cutting speed. */
      fullSpeed: 0.15,
      /** Speed smoothing (s): the spray swells and dies with the cut, never pops. */
      attack: 0.08,
      release: 0.35,
      /** Playback rate (x the clip's own) at a crawl and at full speed: timed to the cut. */
      rate: [0.35, 1.4] as const,
      intensity: 0.9,
      /** Sawdust colour (multiplies the grey element). */
      tint: [1.0, 0.78, 0.52] as const,
    },
    cloud: {
      id: 'sawdust-cloud',
      width: 1.1,
      lift: 0.22,
      /** How fast cutting fills the cloud (level per unit of spray per second) and how long it
       *  takes to settle away (s). */
      fill: 1.6,
      settle: 4,
      intensity: 0.35,
      tint: [1.0, 0.8, 0.58] as const,
    },
    /**
     * Floating dust in the light around the bench and the table (dust-falling, looping). Kept
     * faint: any brighter and its motion-blurred motes read as rain against the dark set.
     */
    dust: {
      id: 'dust-falling',
      intensity: 0.015,
      tint: [1.0, 0.82, 0.6] as const,
      /** Layers: position (offset, m), width (m), loop phase, speed. All stand back in the room
       *  (behind the bench and the table), where motes read as air, never as streaks at the lens. */
      layers: [
        { position: [0.2, 0.5, -2.2], width: 3.4, phase: 0, speed: 0.45 },
        { position: [2.4, 0.7, -2.4], width: 3.8, phase: 0.45, speed: 0.4 },
        { position: [-1.6, 0.5, -0.6], width: 2.6, phase: 0.7, speed: 0.5 },
      ] as const,
    },
    /** A saw-beat change larger than this in one frame is a jump (skip link, reload), not
     *  sawing: no spray, so there is never a burst on load. */
    jumpBeat: 0.2,
    /** How far behind the blade centre (share of blade radius) the teeth leave the wood. */
    behind: 0.6,
    /** Sawdust count for the debug panel and tests: units of spray per unit of saw beat. */
    rate: 9000,
  },

  /** Room: floor, back wall with tools, left wall with the window. (Unmounted: the set replaced
   *  it; kept until you OK deleting Room.tsx.) */
  room: {
    floor: { size: 9, colour: '#3b2c20', boardWidth: 0.16, roughness: 0.9 },
    /** Back wall z offset (m) and its size. */
    backWall: { z: -2.4, size: [7, 3.2] as const, colour: '#4a3a2c' },
    /** Left wall x offset (m), with the window in it. */
    leftWall: { x: -2.6, size: [6, 3.2] as const, colour: '#433427' },
    /** Window: centre (y, z offsets) and size (z, y), m. */
    window: { y: 0.9, z: -0.6, size: [1.4, 1.1] as const, glow: '#ffe3c2', intensity: 1.6 },
    /** Tool board on the back wall (y above the bench top). */
    toolBoard: { y: 0.55, size: [2.4, 1.0] as const, colour: '#5b4632' },
    /** Tool materials. */
    steel: '#6d7276',
    handle: '#7a5534',
    /** Visible light shaft from the window: length (m), cross-section share of the window,
     *  brightness (additive). */
    shaft: { length: 3.2, scale: 0.8, strength: 0.05 },
  },

  /** Warm key over the bench (live shadows on the plank area only), fills and window light. */
  light: {
    key: {
      colour: '#ffb36e',
      /** Offset (m). */
      position: [-0.5, 1.6, 1.15] as const,
      /** A bench lamp's pool in the dim shop: bright, but within the photo's own range. */
      intensity: 8,
      angle: 0.75,
      penumbra: 0.8,
      decay: 1.8,
      distance: 7,
      shadowMapSize: 1024,
      shadowBias: -0.0005,
      shadowNormalBias: 0.02,
      shadowRadius: 5,
    },
    /** Second tungsten spot over the table's floor space (the bench key does not reach it). */
    tableKey: {
      /** Offset (m) from the table centre. */
      position: [-0.5, 2.3, 1.0] as const,
      intensity: 16,
      angle: 0.85,
      penumbra: 0.85,
      decay: 1.8,
      distance: 8,
      shadowMapSize: 1024,
      shadowBias: -0.0005,
      shadowNormalBias: 0.02,
      shadowRadius: 5,
    },
    /** The set's skylight: the bright roof panel in the shop photo, high and in front of the
     *  bench (its direction measured from the photo, scripts/build-workshop-set.ts yaw applied). */
    window: {
      colour: '#ffe7cf',
      /** Direction toward the light. */
      direction: [0.54, 0.8, -0.25] as const,
      intensity: 0.9,
      /** Shadow box half-size (m) around the bench. */
      shadowExtent: 1.6,
      shadowMapSize: 1024,
      shadowBias: -0.0004,
      shadowRadius: 4,
    },
    fillSky: '#7a5638',
    fillGround: '#1a120c',
    /** The photo's own image-based light carries the fill now (WORKSHOP.set.envIntensity). */
    fillIntensity: 0.2,
    /** Share kept while hidden behind the hand-over: the faint warm bounce on the grain. */
    floor: 0.15,
    /** Shares of the bench key and the window light kept once the parts explode, so the bench
     *  sinks into shadow and the table (under its own key) is the one lit subject. Fades with the
     *  explode beat. */
    benchDim: { key: 0.15, window: 0.45 },
  },

  /**
   * The hero table (Stage 6, 0.40-0.56). Its size comes from the hero product in
   * src/content/products.ts; everything here is joinery and choreography. Offsets are metres in
   * the workshop frame (GRAIN_SURFACE origin). The plank we cut becomes the middle top board.
   */
  table: {
    /** Content slug of the hero piece. */
    productSlug: 'meskel-dining-table',
    /** Where the table stands (x), right of the bench on open floor. Along z it is centred on
     *  the long piece, so the plank only moves sideways and down to become the middle board. */
    centreX: 2.0,
    /** Top: this many boards edge to edge, each as wide as the plank (the plank is the middle). */
    boards: 3,
    /** Legs: square section (m) and inset from the top's edges. */
    leg: { size: 0.07, inset: 0.05 },
    /** Aprons under the top: height and thickness (m), set back from the legs' outer faces. */
    apron: { height: 0.09, thickness: 0.024, setBack: 0.012 },
    /** Tenons on each apron end (they sit in mortises in the legs). */
    tenon: { length: 0.03, height: 0.06, thickness: 0.01 },
    /** Exploded offsets from the assembled pose (m, radians): a technical drawing in the air. */
    explode: {
      /** Top boards lift this high and open these gaps between them. */
      topLift: 0.62,
      boardGap: 0.06,
      /** Small tilt of the outer boards (around their long axis). */
      boardTilt: 0.05,
      /** Aprons lift and move out from the centre. */
      apronLift: 0.3,
      apronOut: 0.2,
      /** Legs move out diagonally, rise a little and turn a touch. */
      legOut: 0.24,
      legLift: 0.05,
      legTurn: 0.18,
    },
    /** Where parts other than the plank fly in from, as a multiple of their exploded offset
     *  (outward) plus a lift (m) and a quarter-turn-ish spin (rad) that unwinds on the way. */
    arrive: { out: 3.2, lift: 0.9, spin: 0.5 },
    /** Curved paths: control point lifted this far (m) above the straight line. */
    arc: 0.35,
    /** Explode stagger: the plank leads, then each part starts this much later (share of the
     *  beat), and each flight lasts this share of the beat. */
    stagger: 0.045,
    flight: 0.5,
    /** Assembly order within BEATS.lockJoints (share of the beat): legs, aprons, top. */
    assemble: {
      legs: [0, 0.42] as const,
      aprons: [0.3, 0.72] as const,
      top: [0.58, 1] as const,
    },
    /**
     * How a joint closes (table.ts seat): a weighted glide brings the part this share of the way
     * home by `glide` (share of its window), then the last millimetres are pushed home at a steady
     * speed over `push` and it stops dead: no overshoot, no spring. The click plays on that stop.
     */
    seat: { near: 0.985, glide: 0.86, push: 0.07 },
  },

  /** Labels and dimension lines on the exploded diagram (HTML labels, thin lines). */
  diagram: {
    /** Fade in and out (story progress) inside the orbit hold. */
    fadeIn: [0.442, 0.452] as const,
    fadeOut: [0.478, 0.488] as const,
    lineColour: '#efe4d2',
    lineOpacity: 0.55,
    /** Dimension line offset (m) from the part it measures, and end-tick length. */
    offset: 0.12,
    tick: 0.04,
    /** Leg label height above the leg's centre, as a share of the leg height. */
    legLabelRise: 0.3,
    /** Labels keep at least this far (px) inside the screen's sides: on a narrow phone one near
     *  the edge slides inward rather than being cut. */
    edgeMargin: 12,
  },

  /** Oiling: a cloth wipes along the grain in strokes; a mask target records where it has been. */
  oil: {
    /** Mask target size (texels across, along) per tier. */
    maskSize: { low: [128, 256], medium: [256, 512], high: [256, 512] } as const,
    /** Strokes along the grain, side by side across the top. */
    strokes: 4,
    /** Oil spread (m): cloth half-width, extra spread while it soaks in, and the soft edge. */
    radius: 0.11,
    spread: 0.05,
    soft: 0.025,
    /** Share of the pass over which a wiped spot darkens fully (oil soaking in). */
    soak: 0.12,
    /** Edge raggedness (m) and its noise frequency across / along the grain (per m): oil runs
     *  further along the fibres than across them. */
    ragged: 0.03,
    noiseFreq: [28, 5] as const,
  },

  /** The dry/oiled photo pair of one real board (OilPair.tsx): it takes over the table top over
   *  this share of BEATS.lockJoints (while the top boards seat). */
  oilPair: { fadeIn: [0.62, 0.9] as const },

  /** The oiling cloth: a soft folded linen pad. */
  cloth: {
    size: [0.15, 0.035, 0.11] as const,
    colour: '#d6c9b2',
    roughness: 0.95,
    /** Fold relief (share of size) and its frequency. */
    folds: 0.18,
    foldFreq: 3.2,
    /** Height (m) it hovers in from and leaves to, and the share of the pass spent doing so. */
    lift: 0.25,
    landShare: 0.06,
  },

  /** Joint click on landing (behind the sound toggle), synthesised. */
  click: {
    volume: 0.35,
    /** Band-pass centre (Hz), Q and decay (s): a short wooden knock. */
    band: 1800,
    q: 6,
    decay: 0.05,
  },

  /** Reflection environment for the workshop's metal (built procedurally, no HDRI download): a
   *  dark warm room with the window strip and the bench lamp as the bright spots. Wood and walls
   *  do not use it, so the shared grain material is untouched. */
  env: {
    room: '#2b1d13',
    window: '#ffe7cf',
    windowIntensity: 5,
    lamp: '#ffb36e',
    lampIntensity: 8,
    /** PMREM blur (radians) and how strongly metal reflects it. */
    blur: 0.04,
    metalIntensity: 0.7,
  },

  /** Contact shadows: soft dark blobs where things meet (stand-in for baked AO). */
  contact: {
    opacity: 0.55,
    colour: '#0b0705',
    /** Blob under the bench, as a multiple of the bench top's footprint. */
    benchScale: [1.6, 1.25] as const,
    /** Strip along the foot of the back wall: depth (m) and distance from the wall. */
    wallDepth: 0.8,
    wallOffset: 0.25,
  },

  /** Floating dust in the light (src/three/particles/DustField). */
  dust: {
    /** Box it fills (offsets min/max). */
    min: [-2.2, -0.7, -2.2] as const,
    max: [1.6, 1.6, 1.6] as const,
    size: 0.011,
    colour: '#ffd8a8',
    /** Base brightness, and the boost inside the window shaft. */
    base: 0.08,
    shaft: 1.0,
    /** Shaft radius (m) around the window light's axis. */
    shaftRadius: 0.45,
    /** Drift speed (m/s) and curl-noise scale (per m). */
    speed: 0.025,
    noiseScale: 0.9,
    /** Motes fade in between these camera distances (m): none blooms at the lens. */
    nearFade: [0.18, 0.6] as const,
  },

  /** Sawdust thrown from the blade (src/three/particles/Sawdust). */
  sawdust: {
    /** Particles per unit of saw-beat progress (so fast scrolling throws more). */
    rate: 9000,
    /** Max new particles in one frame. */
    maxPerFrame: 60,
    /** A saw-beat change larger than this in one frame is a jump (skip link, reload), not
     *  sawing: it throws nothing, so there is never a burst on load. */
    jumpBeat: 0.2,
    /** Emission point: how far behind the blade centre (share of blade radius) the teeth leave
     *  the wood, and the height (m) above the plank top. */
    behind: 0.6,
    lift: 0.004,
    size: 0.0028,
    colour: '#e2b787',
    /** Launch speed (m/s), spread and gravity. */
    speed: [0.1, 0.45] as const,
    spread: 0.9,
    gravity: 9.8,
    /** Air drag per second: fine chips stop quickly and pile along the kerf. */
    drag: 3.5,
    /** Seconds until a settled particle fades away (the pool recycles it after). */
    life: 14,
  },

  /** Saw sound behind the toggle: pitch and level follow the scroll speed. */
  sound: {
    volume: 0.3,
    /** Motor pitch (Hz) at rest and at full speed. */
    pitch: [95, 190] as const,
    /** Progress per second that counts as full speed. */
    fullSpeed: 0.02,
    /** Level smoothing (s). */
    glide: 0.08,
    /** Speed smoothing (s): scroll speed is eased so the motor spins up and down. */
    speedSmoothing: 0.12,
    /** Cutting noise: band-pass centre (Hz), Q, and its level relative to the motor. */
    cutBand: 2600,
    cutQ: 0.9,
    cutLevel: 0.55,
  },
} as const;

/** Per-tier workshop settings. */
export const WORKSHOP_TIERS: Record<Tier, { dust: number; sawdust: number; shadows: boolean }> = {
  low: { dust: 300, sawdust: 500, shadows: false },
  medium: { dust: 900, sawdust: 1000, shadows: true },
  high: { dust: 1600, sawdust: 1600, shadows: true },
};
