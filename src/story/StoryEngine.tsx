'use client';

import { useStory } from './useStory';

/** Lazy-loaded (GSAP + Lenis stay out of the initial bundle). Renders nothing. */
export default function StoryEngine() {
  useStory();
  return null;
}
