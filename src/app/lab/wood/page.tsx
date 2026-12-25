import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LabMount } from './LabMount';

/** Dev-only material lab. Never served in production. */
export const metadata: Metadata = { title: 'Wood lab', robots: { index: false, follow: false } };

export default function WoodLabPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <LabMount />;
}
