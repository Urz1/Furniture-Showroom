'use client';

import dynamic from 'next/dynamic';

const RealismLab = dynamic(() => import('./RealismLab'), { ssr: false, loading: () => null });

export function RealismLabMount() {
  return <RealismLab />;
}
