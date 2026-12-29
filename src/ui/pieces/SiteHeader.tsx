import Link from 'next/link';
import { copy } from '@/content/copy';
import { MaikaLogo } from '@/ui/MaikaLogo';
import { COLLECTIONS_HREF } from './data';

/** Header of the pieces pages: the wordmark (home) and the main navigation. */
export function SiteHeader({ current }: { current: 'story' | 'pieces' }) {
  const n = copy.nav;
  return (
    <header className="site-header">
      <Link href="/" aria-label={n.story}>
        <MaikaLogo variant="mono" className="wordmark" />
      </Link>
      <nav aria-label={n.label}>
        <ul className="site-nav">
          <li>
            <Link href="/" aria-current={current === 'story' ? 'page' : undefined}>
              {n.story}
            </Link>
          </li>
          <li>
            <Link href={COLLECTIONS_HREF} aria-current={current === 'pieces' ? 'page' : undefined}>
              {n.pieces}
            </Link>
          </li>
          <li>
            <Link href={`${COLLECTIONS_HREF}#contact`}>{n.contact}</Link>
          </li>
        </ul>
      </nav>
    </header>
  );
}
