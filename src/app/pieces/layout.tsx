import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { brand } from '@/content/brand';
import { copy } from '@/content/copy';
import './pieces.css';

export const metadata: Metadata = {
  title: `${copy.pieces.title} · ${brand.name}`,
  description: copy.pieces.description,
};

export const viewport: Viewport = { themeColor: '#22201d', colorScheme: 'light' };

/** The pieces page: its own stylesheet and paper background. */
export default function PiecesLayout({ children }: { children: ReactNode }) {
  return <div className="pieces-site">{children}</div>;
}
