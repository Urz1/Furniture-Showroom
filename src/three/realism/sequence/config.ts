/**
 * Frame-sequence settings (Realism.md: scroll-scrubbed image sequences). Encoding sizes live in
 * scripts/encode-sequence.ts; these are the runtime caps.
 */
export interface SequenceTierConfig {
  /** Compressed frames kept in memory (MB). A 1080p AVIF frame is ~40-120 KB. */
  encodedCapMB: number;
  /** Decoded bitmaps kept in memory (MB): width x height x 4 bytes each. */
  decodedCapMB: number;
  /** Parallel frame fetches. */
  fetchConcurrency: number;
  /** Parallel decodes (each is a full image decode off the main thread). */
  decodeConcurrency: number;
}

export const SEQUENCE = {
  /** First fetch pass takes every Nth frame (Realism.md: every 8th frame first). */
  coarseStride: 8,
  tiers: {
    low: { encodedCapMB: 24, decodedCapMB: 48, fetchConcurrency: 3, decodeConcurrency: 1 },
    medium: { encodedCapMB: 48, decodedCapMB: 128, fetchConcurrency: 4, decodeConcurrency: 2 },
    high: { encodedCapMB: 96, decodedCapMB: 256, fetchConcurrency: 6, decodeConcurrency: 3 },
  } satisfies Record<'low' | 'medium' | 'high', SequenceTierConfig>,
} as const;

/**
 * Looping element clips (dust, sawdust, mist shot on black) are decoded once, off the main
 * thread, into one single-channel texture array on the GPU. Playback then only changes which layer
 * the shader reads: no per-frame decode or upload (those cost the workshop half its frame rate).
 */
export const ELEMENT_CLIP = {
  /** Widest layer per tier (px); the clip's own tier size is scaled down to fit. GPU memory per
   *  clip is width x height x frames bytes (dust at 800 px: about 54 MB). */
  maxWidth: { low: 480, medium: 640, high: 800 },
  /** Parallel worker decodes per clip. */
  decodeConcurrency: { low: 2, medium: 3, high: 4 },
  /** Workers shared by every clip (each decodes one frame at a time). */
  workers: 2,
  /** Seconds a released clip stays on the GPU, so leaving and re-entering a scene does not
   *  decode it again. */
  keepAliveSeconds: 20,
} as const;
