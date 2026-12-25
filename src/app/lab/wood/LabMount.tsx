'use client';

import dynamic from 'next/dynamic';

const WoodLab = dynamic(() => import('./WoodLab'), { ssr: false, loading: () => null });

export function LabMount() {
  return <WoodLab />;
}
