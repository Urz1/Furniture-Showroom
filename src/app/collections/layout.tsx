import type { Metadata, Viewport } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { brand } from '@/content/brand';
import { copy } from '@/content/copy';
import { tibebUrl } from '@/ui/tibebPattern';
import './collections.css';

export const metadata: Metadata = {
  title: `${copy.pieces.title} · ${brand.name}`,
  description: copy.pieces.description,
};

export const viewport: Viewport = { themeColor: '#22201d', colorScheme: 'light' };

/** The tibeb tile for CSS backgrounds on this page (the collection bar's edge). */
const SITE_STYLE = { '--tibeb': tibebUrl(false) } as CSSProperties;

/** The pieces page: its own stylesheet and paper background. */
export default function PiecesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="pieces-site" style={SITE_STYLE}>
      {children}
    </div>
  );
}
