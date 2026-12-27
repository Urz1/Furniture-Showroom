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

/**
 * The pieces pages. `modal` is a parallel route: a piece opened from /pieces shows in an overlay
 * there (an intercepted /pieces/[slug]); opened directly, /pieces/[slug] is a page of its own.
 */
export default function PiecesLayout({
  children,
  modal,
}: {
  children: ReactNode;
  modal: ReactNode;
}) {
  return (
    <div className="pieces-site">
      {children}
      {modal}
    </div>
  );
}
