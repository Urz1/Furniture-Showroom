import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { copy } from '@/content/copy';
import './globals.css';

/** Demo mode: every page is noindex while demo content is on screen (CLAUDE.md, Demo mode). */
const isDemo = copy.source === 'demo';

export const metadata: Metadata = {
  title: copy.siteTitle,
  description: copy.siteDescription,
  robots: isDemo ? { index: false, follow: false } : undefined,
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
