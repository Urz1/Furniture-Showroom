import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { brand } from '@/content/brand';
import { branchName, branches } from '@/content/branches';
import { known, shown } from '@/content/fill';
import { copy } from '@/content/copy';
import {
  formatAvailability,
  formatHours,
  formatPrice,
  formatSize,
  formatWood,
} from '@/content/format';
import { products } from '@/content/products';
import { DemoLabel } from '@/ui/DemoLabel';

/**
 * A showroom's page: name, address, hours and the pieces on show there. A plain first version;
 * every fact comes from src/content, and one still to be supplied (a FILL marker) is left out.
 */
export function generateStaticParams() {
  return branches.map((b) => ({ slug: b.slug }));
}

export const dynamicParams = false;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const branch = branches.find((b) => b.slug === slug);
  return branch ? { title: `${branchName(branch)} · ${brand.name}` } : {};
}

export default async function ShowroomPage({ params }: Props) {
  const { slug } = await params;
  const branch = branches.find((b) => b.slug === slug);
  if (!branch) notFound();
  const pieces = products.filter((p) => p.branches.includes(branch.slug));
  const address = known(branch.address);
  const hours = formatHours(branch);
  return (
    <>
      <main className="page">
        <p className="page__back">
          <Link href="/">{brand.name}</Link>
        </p>
        <h1 className="page__title">{branchName(branch)}</h1>
        {address && <p className="page__meta">{address}</p>}
        {hours.length > 0 && (
          <section aria-labelledby="hours">
            <h2 id="hours" className="page__heading">
              Opening hours
            </h2>
            <ul className="page__list">
              {hours.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </section>
        )}
        {pieces.length > 0 && (
          <section aria-labelledby="pieces">
            <h2 id="pieces" className="page__heading">
              On show here
            </h2>
            <ul className="page__pieces">
              {pieces.map((p) => {
                const facts = [
                  formatWood(p),
                  formatSize(p),
                  known(p.finish),
                  formatAvailability(p),
                ].filter(Boolean);
                const description = known(p.description);
                return (
                  <li key={p.slug}>
                    <h3>{shown(p.name) ?? copy.categories[p.category]}</h3>
                    {description && <p>{description}</p>}
                    {facts.length > 0 && <p className="page__facts">{facts.join(' · ')}</p>}
                    <p className="page__price">
                      {formatPrice(p.priceEtb) ?? copy.inspect.askPrice}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
      <DemoLabel />
    </>
  );
}
