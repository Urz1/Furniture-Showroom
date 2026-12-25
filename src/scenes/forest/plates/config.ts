/**
 * The real forest and dive (Realism.md: captured first). One full-screen plate in the forest world
 * shows, in story order:
 *   1. the filmed forest walk (Pexels 6487246), scrubbed so it slows exactly like the camera path;
 *   2. a slow push-in on the pine trunk at the right of its last frame (the hero tree);
 *   3. the trunk giving way, ring by ring, to the real cut end (a 100 mm photo of a pine log end),
 *      laid on the cut plane and seen through the story camera, so the existing camera path, depth
 *      of field and hand-over all keep working;
 *   4. finer real macro frames as the camera nears the wood (a 135 mm end-grain photo);
 *   5. real end grain turning into a real flat-sawn board, with the Stage 2 grain function as the
 *      blend mask only, then the grain wipe into the workshop plank (which carries the same board
 *      photo at that spot, src/three/materials/woodGrain/scans.ts).
 * Filmed smoke on black adds the mist, and, inside soft beam-shaped masks, the light shafts.
 *
 * Timings live in src/story/timeline.ts (PLATE_TIMING); this file holds how things look and where
 * the photos sit. Photo positions are in the cut plane's frame: metres from GRAIN_SURFACE, x to the
 * right as the camera sees the stump, z toward the camera. Licences: assets-src/LICENSES.md.
 */
import type { Tier } from '@/three/quality/tiers';

export interface PhotoPlacement {
  /** Texture coordinates (0..1, v down) of the point that sits at `at`. */
  uv: readonly [number, number];
  /** Where that point sits on the cut plane (m, x and z). */
  at: readonly [number, number];
  /** Metres covered by the whole photo width. Height follows the photo's aspect. */
  width: number;
  /** Turn of the photo on the plane (radians, counter-clockwise seen from above). */
  angle: number;
}

export const PLATES = {
  walk: {
    sequence: 'forest-walk',
    /** Large stills of the walk's last frame, per tier (scripts/build-forest-plates.ts). */
    endStill: { low: 1920, medium: 2560, high: 3840 } satisfies Record<Tier, number>,
    /** Above this share of the walk the large still replaces the last sequence frames. */
    stillFrom: 0.995,
    /** Point of the last frame the push-in heads for: the hero pine's bark (uv, v down). */
    pushTarget: [0.865, 0.5] as const,
    /** Zoom at the end of the push-in (1 = the whole frame). */
    pushZoom: 2.1,
    /** Samples of the camera path used to turn progress into distance walked (frame index). */
    pathSamples: 256,
    /** prefers-reduced-motion: the walk shows this many stills, crossfading, instead of a walk. */
    reducedStills: 4,
  },

  /**
   * Story progress from which the photos and the large still load (they are first seen at ~0.16):
   * keeps them out of the first scene's initial download (CLAUDE.md: first assets under 4 MB).
   */
  loadPhotosAt: 0.04,

  /** Colour trims on the footage, toward the audit's dawn reference (cold blue-green, soft). */
  footage: {
    /** Multiplier per channel (linear). */
    tint: [0.78, 0.98, 0.95] as const,
    /** Stops: the clip is an overcast morning; this brings it down to the dark dawn mood. */
    exposure: -1.3,
    /** Lift of the blacks (linear) so the shadows hold the mist's colour. */
    black: 0.004,
    saturation: 0.7,
  },

  /** Filmed smoke on black (grey sequences), as screen layers over the plate. */
  mist: {
    layers: [
      {
        sequence: 'smoke-soft',
        /** Peak brightness added (linear). */
        intensity: 0.16,
        /** Layer size as a share of the screen height (bigger = nearer). */
        scale: 1.6,
        /** Screen offset at the start of the walk and how far it drifts by its end (uv). */
        offset: [0.0, 0.18] as const,
        drift: [-0.08, -0.05] as const,
        /** How much the layer grows over the walk (the camera walks into it). */
        grow: 0.5,
        /** Playback speed (loops per unit of scroll progress). */
        loops: 6,
      },
      {
        sequence: 'smoke-wisps',
        intensity: 0.1,
        scale: 1.1,
        offset: [0.15, 0.05] as const,
        drift: [0.1, -0.02] as const,
        grow: 0.8,
        loops: 9,
      },
    ],
    /** Mist colour (sRGB): the forest's fog glow. */
    colour: '#b9cccb',
    /** Mist layers per tier (low keeps the first). */
    count: { low: 1, medium: 2, high: 2 } satisfies Record<Tier, number>,
  },

  /** Light shafts: the soft smoke plate seen only inside slanted beam masks (screen space). */
  beams: {
    /** Each beam: top x (uv), slant (uv x per uv y, + leans right going down), width (uv). */
    list: [
      { x: 0.64, slant: -0.32, width: 0.07 },
      { x: 0.78, slant: -0.36, width: 0.05 },
      { x: 0.5, slant: -0.28, width: 0.045 },
    ],
    /** Brightness inside a beam (linear). */
    intensity: 0.2,
    /** Beam edge softness (share of its width). */
    soft: 0.6,
    /** Beams fade toward the ground (v at which they are gone). */
    fadeTo: 0.92,
    /** Beams slide outward as the walk advances (uv per walk). */
    spread: 0.12,
    colour: '#bcd4d2',
    enabled: { low: false, medium: true, high: true } satisfies Record<Tier, boolean>,
  },

  /** The real cut end and the dive (photos on the cut plane, see PhotoPlacement). */
  photos: {
    /** Pexels 4153349: pith at (0.622, 0.430), log radius ~1660 px of 5472: width 1660 px = 0.4 m. */
    end: { uv: [0.622, 0.43], at: [0, 0], width: 1.318, angle: 0 } satisfies PhotoPlacement,
    /**
     * The log's outline in the photo (centre, radii as shares of width and height) and the bark:
     * outside it the photo's neighbouring logs are hidden in shadow and mist.
     */
    endOutline: { centre: [0.549, 0.481], radius: [0.317, 0.436], soft: 0.02 },
    /**
     * Pexels 4354638 (135 mm, end grain with saw marks). Turned a quarter so its long side runs
     * along x, where the camera glides. Seen at about 1:1 at the dive's deepest point.
     */
    macro: {
      uv: [0.43, 0.78],
      at: [0.01, 0.0],
      width: 0.144,
      angle: Math.PI / 2,
    } satisfies PhotoPlacement,
    /**
     * Pexels 129733 (flat board, fibres along v). Spans the plank's width (workshop config
     * plank.size x), centred on it, fibres along z (the plank's length); mirror-repeated along z.
     */
    board: { uv: [0.5, 0.5], at: [0, 0], width: 0.32, angle: 0 } satisfies PhotoPlacement,
    /** Photo texture width per tier (scripts/build-forest-plates.ts). */
    widths: {
      end: { low: 1536, medium: 2048, high: 3072 },
      macro: { low: 1024, medium: 1536, high: 2304 },
      board: { low: 1024, medium: 1536, high: 2048 },
    } satisfies Record<string, Record<Tier, number>>,
    /** Share of each photo's own colour kept against the one wood colour (1 = untinted). */
    ownColour: 0.35,
    /**
     * The macro photo takes over from the cut-end photo as screen pixels per cut-end texel grow:
     * from x (still sharp) to y (magnified).
     */
    macroAt: [0.9, 1.8] as const,
    /** Softness of the ring-ordered switch to the board (mask units). */
    soft: 0.22,
    /** Around the log: the shadowed forest floor seen from above (sRGB) and how much shows. */
    ground: '#26302e',
    groundMix: 0.8,
  },

  /** Light on the photos: cold dawn at the cut, warming toward the workshop's tungsten. */
  light: {
    /** Per channel (linear) at the cut, in the forest's cold grade. */
    dawn: [0.8, 0.95, 1.0] as const,
    /** Stops at the cut: as dark as the graded footage, so the dissolve stays in one scene. */
    dawnExposure: -0.9,
    /**
     * Per channel once the grain has warmed: matched to how the workshop's lit plank renders the
     * same board photo at the hand-over (measured from e2e/screenshots/grain-match.png), so the
     * wipe is the same wood in the same light.
     */
    warm: [0.67, 0.42, 0.28] as const,
    warmExposure: 0.0,
  },
} as const;
