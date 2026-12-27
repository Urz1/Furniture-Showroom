import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { brand } from '@/content/brand';
import { copy } from '@/content/copy';
import { products } from '@/content/products';
import { DemoLabel } from '@/ui/DemoLabel';
import { PieceDetail } from '@/ui/pieces/PieceDetail';
import { SiteHeader } from '@/ui/pieces/SiteHeader';
import { findPiece, roomId } from '@/ui/pieces/data';

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const piece = findPiece((await params).slug);
  return piece ? { title: `${piece.name} · ${brand.name}` } : {};
}

/** A piece's own page: opened directly (a shared link, no JavaScript, a search engine). */
export default async function PiecePage({ params }: Props) {
  const piece = findPiece((await params).slug);
  if (!piece) notFound();
  return (
    <>
      <SiteHeader current="pieces" />
      <main className="piece-page">
        <p className="piece-page__back">
          <Link href={`/pieces#${roomId(piece.category)}`}>{copy.pieces.back}</Link>
        </p>
        <PieceDetail piece={piece} headingLevel={1} />
      </main>
      <DemoLabel />
    </>
  );
}
