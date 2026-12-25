'use client';

import dynamic from 'next/dynamic';

/** The whole 3D experience is a lazy, client-only chunk so it never blocks first paint. */
const Experience = dynamic(() => import('@/three/Experience'), { ssr: false, loading: () => null });

export function SceneMount() {
  return <Experience />;
}
