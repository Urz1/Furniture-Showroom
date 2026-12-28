/**
 * Inspect mode (Stage 9): every timing, distance and limit for lifting, turning and framing a
 * showroom piece. Lengths in metres, angles in radians, times in seconds, screen sizes in CSS px.
 */
export const INSPECT = {
  hover: {
    /** Desktop hover: the piece rises this far (1 cm), and the cursor turns into a pointer. */
    lift: 0.01,
    /** Smooth time of the hover rise. */
    smooth: 0.08,
    /** Pointer moves are raycast at most this often (ms). */
    throttleMs: 40,
  },
  lift: {
    /** Selected piece rises this far off the floor... */
    height: 0.12,
    /** ...on a critically damped spring (Realism.md: real weight, never bouncy): stiffness
     *  (1/s²) and damping (1/s, 2·√stiffness, so it arrives without overshoot). */
    stiffness: 70,
    damping: 16.8,
  },
  stage: {
    /** Before turning, a piece may slide (on its lift) up to this far into open floor, so it has
     *  room to turn without touching walls or other pieces. */
    maxSlide: 0.9,
    /** Slide search step. */
    slideStep: 0.05,
    /** Clearance kept from walls and other pieces while turning or sliding. */
    clearance: 0.03,
    /** When the hero table is lifted, its chairs push back this far (as if people stood up),
     *  giving it room to swing. */
    chairPull: 0.45,
    /** Turn clearance is sampled at this angular step. */
    angleStep: (2 * Math.PI) / 180,
  },
  turn: {
    /** Slow automatic turn of a piece that has room for a full turn (rad/s). */
    rate: 0.22,
    /** A piece without room for a full turn swings instead: at most this far each way... */
    swing: 0.6,
    /** ...and a photo card (flat, its back is plain) never further than this. */
    cardSwing: 0.32,
    /** Swing period (s). */
    swingPeriod: 9,
    /** Drag: radians per CSS px, and how quickly a flick's spin dies away (s). */
    dragSpeed: 0.008,
    inertia: 0.55,
    /** After a drag the automatic turn waits this long before it picks up again. */
    resumeAfter: 1.6,
    /** On close the turn eases back to the piece's own angle with this smooth time. */
    settleSmooth: 0.35,
  },
  camera: {
    /** Blend time of the camera into and out of the inspect view (smooth time). */
    blend: 0.45,
    /** Three-quarter view: turned this far off the line from the piece to the room's best view,
     *  and raised this far above level. */
    yaw: 0.55,
    /** If a wall stops the camera short, these multiples of yaw are tried in turn (the other
     *  side first, then closer to and further from the best-view line). */
    yawFallbacks: [-1, 0.5, -0.5, 1.6, -1.6, 0],
    pitch: 0.32,
    /** Steeper looks tried (rad) when every turn is still short of the walls: in a small real
     *  room a bed or a bookcase is framed from higher up instead. */
    pitchFallbacks: [0.6, 0.85],
    /** The piece's turning sphere fills the free part of the screen up to this share. */
    fill: 0.78,
    /** Lens of the inspect view; it widens (up to max) only if a wall stops the camera. */
    fov: 38,
    fovMax: 64,
    /** The camera stays this far inside the room's walls and below the ceiling. */
    wallMargin: 0.3,
    /** Never closer than this to the piece's centre. */
    minDistance: 0.9,
    /** Zoom (distance factor) limits for wheel and pinch, and wheel sensitivity per px. */
    zoomMin: 0.72,
    zoomMax: 1.35,
    wheelSpeed: 0.0012,
    /** Wheel out past the far zoom limit by this much (px of delta) and inspect mode closes:
     *  scrolling ends it. */
    closeOverscroll: 260,
  },
  /** Hover and inspect keep the room's own light (nothing dims). A soft rim instead of an
   *  outline: one spot (always mounted, at zero when idle) behind and above the piece as the
   *  camera sees it, so its far edges catch a line of light, as a lamp behind it would. */
  rim: {
    /** Spot intensity at full rim, its cone (rad) and softness. */
    intensity: 14,
    angle: 0.5,
    penumbra: 1,
    /** Distance (m) behind the piece (away from the camera) and height above its top. */
    back: 1.4,
    height: 1.1,
    colour: '#fff1df',
    /** Rim weight on hover, and while the piece is lifted (the card is open). */
    hover: 1,
    inspect: 0.55,
    /** Smooth time (s) of the rim fading in and out. */
    smooth: 0.18,
  },
  tap: {
    /** A tap moves less than this (px) and lasts less than this (ms); anything else is a swipe or
     *  a drag and never selects. */
    slop: 8,
    maxMs: 350,
    /** A touch this soon (ms) after the page last scrolled is the finger stopping a fling, not a
     *  tap: it never opens a piece (on a phone that opened inspect mid-scroll and the page "stuck"). */
    afterScrollMs: 350,
  },
  /**
   * On touch, a drag on the canvas mostly up or down while inspecting closes the card: the
   * visitor is trying to scroll on (a sideways drag still turns the piece). Distance (px), and how
   * much more vertical than sideways it must be.
   */
  swipeClose: { px: 40, ratio: 1.5 },
  /** Screen space kept free around the card for the piece (CSS px): top bar, bottom bar (demo
   *  label), sides, and the gap between the piece and the card. */
  screen: { top: 64, bottom: 56, side: 24, gap: 24 },
  /** Below this viewport width the card is a bottom sheet; at or above, a column on the right. */
  sideCardMinWidth: 768,
  /** Swipe distance (px) on the bottom sheet that closes it (down, or up once it has nothing left
   *  to scroll: src/ui/InspectCard.tsx). */
  sheetCloseSwipe: 60,
} as const;
