/**
 * The poster stills of the story's first frame (src/ui/Poster.tsx, scripts/capture-posters.ts).
 */
export const POSTERS = {
  views: [
    {
      /** public/posters/<name>.avif|webp */
      name: 'forest-landscape',
      /** Viewport the frame is captured at, CSS px, and its pixel ratio. */
      width: 1600,
      height: 900,
      scale: 1,
      /** Tier the canvas draws at for the capture (what that screen usually gets). */
      tier: 'high',
      /** Width of the saved still (px). */
      outWidth: 1600,
    },
    {
      name: 'forest-portrait',
      width: 430,
      height: 932,
      scale: 2,
      tier: 'medium',
      outWidth: 720,
    },
  ],
  /** Wait after the canvas has shown before capturing (ms): camera settled, mist in. */
  settleMs: 4000,
  /** Encoder quality: a dark, soft frame keeps well at low settings. */
  avifQuality: 50,
  webpQuality: 72,
} as const;
