import type { NextConfig } from 'next';

/**
 * While the site shows the demo brand (see CLAUDE.md, Demo mode), every response carries
 * X-Robots-Tag: noindex. Flip DEMO_MODE off only when real client content replaces src/content.
 */
const DEMO_MODE = true;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['three'],
  async headers() {
    if (!DEMO_MODE) return [];
    return [{ source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }];
  },
};

export default nextConfig;
