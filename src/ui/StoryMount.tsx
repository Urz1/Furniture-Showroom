'use client';

import dynamic from 'next/dynamic';

/** GSAP + Lenis load lazily; until then the page scrolls natively. */
const StoryEngine = dynamic(() => import('@/story/StoryEngine'), {
  ssr: false,
  loading: () => null,
});

export function StoryMount() {
  return <StoryEngine />;
}
