import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { brand } from '@/content/brand';
import { copy } from '@/content/copy';
import './globals.css';

/**
 * Every page stays noindex until the client has signed off on the content (brand.signedOff), and
 * always while demo content is on screen (CLAUDE.md, Demo mode).
 */
const noindex = copy.source === 'demo' || brand.source !== 'client' || !brand.signedOff;

export const metadata: Metadata = {
  title: copy.siteTitle,
  description: copy.siteDescription,
  robots: noindex ? { index: false, follow: false } : undefined,
};

export const viewport: Viewport = {
  themeColor: '#0e1615',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
