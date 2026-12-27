import { notFound } from 'next/navigation';
import { copy } from '@/content/copy';
import { products } from '@/content/products';
import { DetailDialog } from '@/ui/pieces/DetailDialog';
import { PieceDetail } from '@/ui/pieces/PieceDetail';
import { findPiece } from '@/ui/pieces/data';

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

/** A piece opened from /pieces: its detail in an overlay over the page. */
export default async function PieceOverlay({ params }: { params: Promise<{ slug: string }> }) {
  const piece = findPiece((await params).slug);
  if (!piece) notFound();
  return (
    <DetailDialog close={copy.pieces.close}>
      <PieceDetail piece={piece} headingLevel={2} />
    </DetailDialog>
  );
}
