import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RealismLabMount } from './RealismLabMount';

/** Dev-only lab: sequence, splat and scanned mesh under one grade. Never served in production. */
export const metadata: Metadata = { title: 'Realism lab', robots: { index: false, follow: false } };

export default function RealismLabPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <RealismLabMount />;
}
