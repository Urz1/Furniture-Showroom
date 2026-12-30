/**
 * Showroom (scene 5): one room per branch in src/content/branches.ts, in that order, side by side
 * along +x. The first is the hero dining room the table is revealed in (Stage 7); the camera then
 * walks sideways through doorways from room to room (Stage 8). Every number lives here, with what
 * it does. Positions are offsets (m) in the workshop frame (from GRAIN_SURFACE), because the first
 * room is built around the very table the workshop made (see layout.ts); a room kit's positions
 * are relative to its room's origin (for the first room, the table centre on the floor).
 * Colours are sRGB hex.
 */
import type { RoomTheme } from '@/content/schemas';
import type { Tier } from '@/three/quality/tiers';

type V2 = readonly [number, number];
type V3 = readonly [number, number, number];

/** Where a piece stands in a room kit. `at` is its centre on the floor (x, z), relative to the
 *  room origin; `wall` puts its back against that wall instead, facing into the room (the coordinate
 *  across the wall is then worked out from the piece's depth); otherwise `turn` is its turn
 *  about y (it faces +z unturned). */
export interface KitAnchor {
  /** Product categories (products.ts `category`) that may stand here, first match wins. */
  accepts: readonly string[];
  at: V2;
  wall?: 'back' | 'right' | 'left';
  turn?: number;
}

/**
 * The room itself: a real 360 photo of an empty, unbranded room (Poly Haven, CC0), ground-
 * projected on a dome around the camera stop, with the same photo's HDR as the room's light and
 * reflections (Realism.md: captured first). Built by scripts/build-showroom.ts.
 */
export interface RoomPhoto {
  /** Source folder and file under assets-src/hdri. */
  id: string;
  src: string;
  /** Turn (share of a full turn) baked into the photo, so its walls line up with the room's
   *  axes and its best wall (windows) lies where the camera looks. */
  yaw: number;
  /** Height (m) of the photographer's camera above the floor, solved from a door's top and
   *  bottom in the photo (doors 2.0-2.2 m). The camera stop is at this height. */
  height: number;
  /** Where the photo was taken (x, z) relative to the room origin: the dome's centre and the
   *  camera stop (a 360 photo is only exact from where it was shot). */
  centre: V2;
  /** Dome radius (m): about the distance to the walls, so they keep their size. */
  radius: number;
  /** Grade (linear, baked into backdrop and light): exposure in stops, tint, saturation kept. */
  exposure: number;
  tint: V3;
  saturation: number;
  /** The room's window light (direction measured by the build, see rooms-manifest.json):
   *  intensity and colour of the sun-like light that casts the pieces' shadows. */
  sun: { intensity: number; colour: string };
  /** Reflections and ambient from the room's own HDR (world environment intensity). */
  envIntensity: number;
}

/** One theme's room kit: furniture anchors, photo-card spots, dressing and the best view. */
export interface RoomKit {
  photo: RoomPhoto;
  /** Walls (m) relative to the room origin, measured from the photo after its turn:
   *  x [left, right], z [back, front]. Pieces, cards, the walk and inspect keep inside them. */
  extent: { x: V2; z: V2 };
  /** z of the walk line (relative to the origin): the camera walks along it from room to room,
   *  through doorways in the side walls. Every room's line is the same line in the world. */
  doorZ: number;
  anchors: readonly KitAnchor[];
  /** Where pieces without a 3D model (or without an anchor) stand as framed photo cards, in
   *  order; each card turns to face the room's best view. */
  cards: readonly { at: V2 }[];
  /** Linen rug: centre (x, z) and size (m). */
  rug: { at: V2; size: V2 } | null;
  /** Pendant over a point (x, z); its rim height above the floor. */
  pendant: { at: V2; rim: number } | null;
  /** A print on a wall: centre (x along the back wall), height of its centre above the floor. */
  art: { x: number; y: number } | null;
  /** Wall and floor tint for this theme (multiplies the shared plaster and oak). */
  wall: string;
  floor: string;
  /** The room's best view (the snap view): camera and look-at relative to the room origin, fov.
   *  Not used for the first room: its view is the table reveal's end frame (timeline.ts). */
  view: { position: V3; lookAt: V3; fov: number };
}

export const SHOWROOM = {
  /** Workshop -> showroom blend (high/medium tier): the room grows out of the table top. */
  wipe: {
    /** Radius (m) of the grown region at the start and the end of the window... */
    radius: [0.02, 8] as const,
    /** ...growing as progress^curve: slow at the table top, then an even pace through room scale,
     *  so the walls (3-6 m out) turn over several frames, not one (a log scale crossed them in
     *  a single frame and read as a flash). */
    radiusCurve: 2.2,
    /** Edge softness, as a share of the radius. */
    soft: 0.22,
    /** How far the grain pushes the edge in and out, as a share of the radius. */
    grainAmp: 0.55,
    /** Slow noise on the edge (share of the radius) and its frequency (per radius). */
    noise: 0.3,
    noiseFreq: 2.2,
    /** Share of the window over which whatever the radius never reaches (the far window wall
     *  of the room photo) fades in. From 0.85 it arrived in about one scroll step and read as a
     *  flash (e2e/table.spec.ts); from 0.6 it eases in under the growing room. */
    settle: [0.6, 1] as const,
  },

  /** The room photos (kits[theme].photo): backdrop widths per tier (2:1 equirect), AVIF
   *  quality, the light copy's width, and the shadow catcher's darkness on the photo floor. */
  photo: {
    widths: { low: 2048, medium: 2048, high: 4096 } as Record<Tier, number>,
    quality: 58,
    lightWidth: 512,
    shadowOpacity: 0.32,
    /** Scanned pieces' texture edge (px): full set, and the low set used by the low tier and on
     *  touch screens. */
    scanTexture: { full: 2048, low: 1024 },
    /** Doorway crossfade: share of the doorway pass (walk room coordinate) over which the next
     *  room's photo, light and pieces take over, centred on the doorway. */
    crossfade: 0.55,
    /** The window light: the lowest it may come from (y of its unit direction; a window's
     *  brightest patch reads near the horizon, real light through it falls steeper), its
     *  distance (m) from the room's centre, and the shadow box's margin (m) around the room. */
    sunMinHeight: 0.5,
    sunDistance: 14,
    shadowMargin: 0.5,
  },

  /** Room shell (no longer drawn: the photos are the rooms); its height is the ceiling the camera
   *  rises through into the city, and its wall thickness the gap between neighbouring rooms. */
  room: {
    /** Extent (m) from the table centre: x (left wall with windows, right wall), z (back, front). */
    x: [-3.3, 3.5] as const,
    z: [-3.7, 3.6] as const,
    height: 3.3,
    wallThickness: 0.16,
    wall: '#e6dfd3',
    ceiling: '#eeeae3',
    roughness: 0.92,
    /** Skirting board along the walls. */
    skirting: { height: 0.1, depth: 0.018, colour: '#dcd3c4' },
    /** Pale oak floorboards running along z (with the table). */
    floor: {
      colour: '#c7a983',
      boardWidth: 0.19,
      boardLength: 2.1,
      roughness: 0.5,
    },
  },

  /** Tall windows in the left (-x) wall, centred on the table (z). */
  windows: {
    count: 3,
    width: 1.05,
    height: 2.45,
    sill: 0.4,
    gap: 0.75,
    /** Frame and glazing bars (m) and their colour. */
    frame: 0.06,
    bar: 0.03,
    /** Horizontal bars per window. */
    bars: 2,
    frameColour: '#3b3834',
    /** The garden outside: a soft gradient panel beyond the glass (emissive, casts nothing). */
    outside: {
      distance: 2.2,
      top: '#f3f1ea',
      bottom: '#b9c6a8',
      intensity: 1.35,
    },
  },

  light: {
    /** Each room's window light's shadow (RoomPhoto; its direction comes from the room's photo):
     *  map size and softness. `shadowExtent` was the drawn rooms' shadow box (Room.tsx). */
    sun: {
      shadowExtent: 4.6,
      shadowMapSize: 2048,
      shadowBias: -0.0004,
      shadowNormalBias: 0.025,
      shadowRadius: 6,
    },
    /** Reflection map of the drawn rooms (procedural, showroomEnv.ts; unmounted since the photo
     *  rooms, each of which brings its own HDR): a bright room, three tall windows. */
    env: {
      room: '#cfc7bb',
      window: '#fbf8f1',
      windowIntensity: 4,
      blur: 0.035,
      intensity: 0.32,
    },
  },

  /** Doorways in the side walls between neighbouring rooms (the camera walks through them). */
  door: {
    /** Centre z, relative to the room origin (near the front wall, where the camera walks). */
    z: 2.3,
    width: 1.3,
    height: 2.25,
    /** Lining (jambs and head) inside the opening: thickness (m) into the opening. */
    lining: 0.035,
  },

  /** Rooms after the first have their windows in the back wall (-z): this many, centred at x,
   *  this far apart (m, edge to edge), so the main piece can stand between them. Same size and
   *  frames as the first room's (`windows`). */
  windowsOnBack: { x: 0.1, count: 2, gap: 2.6 },

  /** The camera's walk from room to room (timing in timeline.ts, ROOM_WALK). */
  walk: {
    /** Eye height above the floor (m) for the doorway pass. */
    eye: 1.42,
    /** Distance (m) before and after the doorway's wall where the camera lines up with it. */
    approach: 0.95,
    /** Look-at while passing: this far ahead (m) along +x, toward the next room's back, and down. */
    lookAhead: 3.2,
    lookIn: -1.4,
    lookDown: 0.35,
    /** During a room's hold the camera drifts this far (m) along +x: never quite still. */
    drift: 0.05,
    /** No-clip margin (m) the camera keeps from any wall or doorway edge (tested). */
    margin: 0.25,
  },

  /** Framed photo card standing in for a piece without a 3D model: frame, stand, canvas. */
  card: {
    /** Picture size (m), its centre height above the floor, frame width and depth. */
    size: [0.6, 0.82] as V2,
    y: 1.05,
    frame: 0.03,
    depth: 0.025,
    frameColour: '#2f2b27',
    /** Canvas pixels per metre (high/medium; low halves it). */
    pixelsPerMetre: 900,
    paper: '#f1ebe1',
    backdrop: ['#e7dccb', '#cdbca4'] as const,
    ink: '#2a2420',
    muted: '#6d6258',
    /** Easel legs: section and splay (m). */
    leg: 0.025,
    splay: 0.22,
  },

  /** Which products have a 3D model, and of what kind. `scan`: a real scanned piece (Poly Haven,
   *  CC0, public/models/showroom/<slug>.glb, built by scripts/build-showroom.ts), shown at its own
   *  size (products.ts carries that size), `turn` (rad) about y so it faces +z. The others are
   *  built from the product's size. Pieces without a model stand as photo cards. `hero` is the
   *  table made in the workshop (its own world root). */
  models: {
    'meskel-dining-table': { kind: 'hero' },
    'buna-dining-chair': { kind: 'diningChairs' },
    'gebeta-sideboard': { kind: 'scan', id: 'modern_wooden_cabinet', turn: 0 },
    'mesob-round-table': { kind: 'scan', id: 'round_wooden_table_02', turn: 0 },
    'koso-lounge-chair': { kind: 'scan', id: 'modern_arm_chair_01', turn: 0 },
    'entoto-bench': { kind: 'table', top: 0.05, leg: 0.05, inset: 0.12, apron: 0 },
    'tej-coffee-table': { kind: 'table', top: 0.04, leg: 0.045, inset: 0.06, apron: 0.06 },
    'piassa-writing-desk': { kind: 'scan', id: 'wooden_table_02', turn: 0 },
    'sheba-three-seat-sofa': { kind: 'sofa', seats: 3, fabric: '#b9ad9b' },
    'wof-queen-bed': { kind: 'bed', linen: '#ece6dc', throw: '#a98b6c' },
    'chereka-nightstand': { kind: 'scan', id: 'side_table_01', turn: 0 },
    'tibeb-wardrobe': { kind: 'case', doors: 2, drawers: 0, shelves: 0, legHeight: 0.06 },
    'abeba-dresser': { kind: 'case', doors: 0, drawers: 3, shelves: 0, legHeight: 0.1 },
    'gojo-shelf': { kind: 'case', doors: 0, drawers: 0, shelves: 4, legHeight: 0.04 },
    'arada-bookcase': { kind: 'scan', id: 'wooden_display_shelves_01', turn: Math.PI / 2 },
  } as Record<string, PieceModel>,

  /** Room kits per theme (positions relative to the room origin; room extent in `room`). */
  kits: {
    // The hero room (origin: the table centre). A tall hall with arched windows; turned so the
    // windows stand behind the table as the reveal ends.
    dining: {
      photo: {
        id: 'old_room',
        src: 'assets-src/hdri/old_room/old_room_4k.hdr',
        yaw: 0.75,
        height: 1.5,
        centre: [1.7, 2.2],
        radius: 4.3,
        exposure: 0,
        tint: [1, 0.99, 0.97],
        saturation: 0.85,
        sun: { intensity: 2.4, colour: '#fff3e4' },
        envIntensity: 1,
      },
      extent: { x: [-2.9, 5.7], z: [-2.0, 5.8] },
      doorZ: 2.2,
      anchors: [
        { accepts: ['Dining table'], at: [0, 0] },
        { accepts: ['Chair'], at: [0, 0] },
        { accepts: ['Sideboard'], at: [0, 0], wall: 'back' },
        { accepts: ['Bench'], at: [0, -0.2], wall: 'left' },
        { accepts: ['Dining table'], at: [3.4, -0.7] },
      ],
      cards: [{ at: [3.6, 1.0] }, { at: [-2.0, 2.6] }],
      rug: null,
      pendant: null,
      art: null,
      wall: '#ffffff',
      floor: '#ffffff',
      // The first room's view is the reveal end frame (timeline.ts), at the photo's centre.
      view: { position: [1.7, 1.5, 2.2], lookAt: [-0.3, 0.45, -0.8], fov: 44 },
    },
    // A bright, empty house: window light from the left, the plain wall behind the sofa.
    living: {
      photo: {
        id: 'lebombo',
        src: 'assets-src/hdri/lebombo/lebombo_4k.hdr',
        yaw: 0.44,
        height: 1.35,
        centre: [0, 0],
        radius: 2.6,
        exposure: 0,
        tint: [1, 1, 1],
        saturation: 0.88,
        sun: { intensity: 2.6, colour: '#fff4e6' },
        envIntensity: 1,
      },
      extent: { x: [-1.86, 2.9], z: [-2.9, 2.3] },
      doorZ: 0,
      anchors: [
        { accepts: ['Sofa'], at: [-0.2, 0], wall: 'back' },
        { accepts: ['Coffee table'], at: [-0.2, -1.55] },
        { accepts: ['Armchair'], at: [1.75, -1.35], turn: -1.22 },
        { accepts: ['Shelving', 'Bookcase'], at: [0, -2.2], wall: 'right' },
      ],
      cards: [{ at: [-1.2, 1.3] }],
      rug: null,
      pendant: null,
      art: null,
      wall: '#ffffff',
      floor: '#ffffff',
      view: { position: [0, 1.35, 0], lookAt: [0.25, 0.6, -2.0], fov: 62 },
    },
    // A small, quiet room: the balcony door behind the camera lights the bed from the front.
    bedroom: {
      photo: {
        id: 'small_empty_room_1',
        src: 'assets-src/hdri/small_empty_room_1/small_empty_room_1_4k.hdr',
        yaw: 0.15,
        height: 1.44,
        centre: [0, 0],
        radius: 2.2,
        exposure: 0,
        tint: [1, 1, 1],
        saturation: 0.9,
        sun: { intensity: 1.6, colour: '#f6f2ec' },
        envIntensity: 1,
      },
      extent: { x: [-1.49, 1.49], z: [-3.1, 1.98] },
      doorZ: 0,
      anchors: [
        { accepts: ['Bed'], at: [0.05, 0], wall: 'back' },
        { accepts: ['Bedside table'], at: [-1.15, 0], wall: 'back' },
        { accepts: ['Chest of drawers'], at: [0, 1.2], wall: 'right' },
      ],
      cards: [{ at: [-1.0, 1.25] }],
      rug: null,
      pendant: null,
      art: null,
      wall: '#ffffff',
      floor: '#ffffff',
      view: { position: [0, 1.44, 0], lookAt: [0, 0.65, -2.3], fov: 64 },
    },
    // A small study: the desk under the window, the bookcase on the left wall.
    office: {
      photo: {
        id: 'small_empty_room_4',
        src: 'assets-src/hdri/small_empty_room_4/small_empty_room_4_4k.hdr',
        yaw: 0.67,
        height: 1.41,
        centre: [0, 0],
        radius: 2.0,
        exposure: 0,
        tint: [1, 1, 1],
        saturation: 0.9,
        sun: { intensity: 1.8, colour: '#f8f4ee' },
        envIntensity: 1,
      },
      extent: { x: [-1.46, 1.24], z: [-2.47, 2.38] },
      doorZ: 0,
      anchors: [
        { accepts: ['Desk'], at: [-0.05, 0], wall: 'back' },
        { accepts: ['Bookcase', 'Shelving'], at: [0, -1.2], wall: 'left' },
      ],
      cards: [{ at: [0.7, 1.45] }],
      rug: null,
      pendant: null,
      art: null,
      wall: '#ffffff',
      floor: '#ffffff',
      view: { position: [0, 1.41, 0], lookAt: [-0.1, 0.65, -2.2], fov: 60 },
    },
  } satisfies Record<RoomTheme, RoomKit>,

  /** Dining chairs (model kind diningChairs) set around the room's dining table, three along
   *  each long side, facing it. */
  chairs: {
    perSide: 3,
    /** Spacing along the table (m) and gap from the table edge to the seat front. */
    spacing: 0.62,
    gap: 0.06,
    /** Seat height, thickness; leg and back post section; back rails. */
    seatHeight: 0.45,
    seatThickness: 0.035,
    leg: 0.034,
    rails: { count: 3, height: 0.05, thickness: 0.018, top: 0.06 },
    /** Small per-chair offsets so the set looks lived in: pull-out (m) and turn (rad). */
    jitter: [
      [0.02, 0.03],
      [0.09, -0.06],
      [0, 0.01],
      [0.05, 0.04],
      [0.0, -0.02],
      [0.14, 0.12],
    ] as const,
  },

  /** Case furniture (sideboard, drawers, wardrobe, shelves; model kind case). */
  casework: {
    /** Gap from the wall behind it (m), also used by every piece placed against a wall. */
    wallGap: 0.04,
    leg: 0.035,
    /** Door and drawer seams (m), and side / shelf board thickness of open shelving. */
    seam: 0.004,
    board: 0.024,
  },

  /** Upholstered pieces: shares of the product's size (sofa, bed). */
  sofa: { seatHeight: 0.42, arm: 0.16, back: 0.2, base: 0.12, cushionGap: 0.012, roughness: 0.95 },
  bed: {
    frame: 0.32,
    mattress: 0.22,
    headboard: 0.06,
    rail: 0.05,
    pillow: [0.55, 0.12, 0.38] as V3,
  },

  /** A print on the wall: a soft abstract of warm ground and pale sky. */
  art: {
    size: [1.1, 0.75] as const,
    frame: 0.025,
    frameColour: '#2f2b27',
    top: '#e4d8c3',
    bottom: '#a8724a',
  },

  /** Linen rug colours. */
  rug: { colour: '#d9cfbf', border: '#bfae95', roughness: 1 },

  /** Pendant: cord, shade, and a warm glow inside. */
  pendant: {
    radius: 0.22,
    height: 0.2,
    colour: '#2d2a26',
    glow: '#ffd8a8',
    glowIntensity: 1.4,
  },

  /** Soft blobs where furniture meets the floor (stand-in for baked AO). */
  contact: { colour: '#3a2c20', opacity: 0.45 },
} as const;

/** How a product with a model is built (sizes from products.ts). */
export type PieceModel =
  | { kind: 'hero' }
  | { kind: 'scan'; id: string; turn: number }
  | { kind: 'diningChairs' }
  | { kind: 'case'; doors: number; drawers: number; shelves: number; legHeight: number }
  | { kind: 'table'; top: number; leg: number; inset: number; apron: number }
  | { kind: 'sofa'; seats: number; fabric: string }
  | { kind: 'bed'; linen: string; throw: string };

/** Per-tier showroom settings: sun shadows, and photo-card canvas size (share of full). */
export const SHOWROOM_TIERS: Record<
  Tier,
  { shadows: boolean; shadowMapSize: number; cardScale: number }
> = {
  low: { shadows: false, shadowMapSize: 1024, cardScale: 0.5 },
  medium: { shadows: true, shadowMapSize: 1024, cardScale: 0.75 },
  high: { shadows: true, shadowMapSize: SHOWROOM.light.sun.shadowMapSize, cardScale: 1 },
};
