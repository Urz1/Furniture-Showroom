'use client';

import { useEffect } from 'react';
import { startScrollEngine } from './scroll';

/** Mounts the scroll engine once for the page. scroll -> progress -> story state. */
export function useStory(): void {
  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const engine = startScrollEngine({
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      exposeDebug: search.has('debug') || navigator.webdriver,
    });
    return () => engine.destroy();
  }, []);
}
