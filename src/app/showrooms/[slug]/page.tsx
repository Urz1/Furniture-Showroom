import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { brand } from '@/content/brand';
import { branches } from '@/content/branches';
import { copy } from '@/content/copy';
import { formatAvailability, formatPrice, formatSize, formatWood } from '@/content/format';
import { products } from '@/content/products';
import { DemoLabel } from '@/ui/DemoLabel';

/**
 * A branch's page: name, area, hours and the pieces on show there. A plain first version (the
 * pages stage adds the design, map and contact); every fact comes from src/content.
 */
export function generateStaticParams() {
  return branches.map((b) => ({ slug: b.slug }));
}

export const dynamicParams = false;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const branch = branches.find((b) => b.slug === slug);
  return branch ? { title: `${branch.name} · ${brand.name}` } : {};
}

export default async function ShowroomPage({ params }: Props) {
  const { slug } = await params;
  const branch = branches.find((b) => b.slug === slug);
  if (!branch) notFound();
  const pieces = products.filter((p) => p.branch === branch.slug);
  return (
    <>
      <main className="page">
        <p className="page__back">
          <Link href="/">{brand.name}</Link>
        </p>
        <h1 className="page__title">{branch.name}</h1>
        <p className="page__meta">
          {copy.showroom.themes[branch.theme]} · {branch.address}
        </p>
        <section aria-labelledby="hours">
          <h2 id="hours" className="page__heading">
            Opening hours
          </h2>
          <ul className="page__list">
            {branch.hours.map((h) => (
              <li key={h.days}>
                {h.days}: {h.open}–{h.close}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="pieces">
          <h2 id="pieces" className="page__heading">
            On show here
          </h2>
          <ul className="page__pieces">
            {pieces.map((p) => (
              <li key={p.slug}>
                <h3>{p.name}</h3>
                <p>{p.description}</p>
                <p className="page__facts">
                  {formatWood(p)} · {formatSize(p)} · {p.finish} · {formatAvailability(p)}
                </p>
                <p className="page__price">{formatPrice(p.priceEtb)}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <DemoLabel />
    </>
  );
}
