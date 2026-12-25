import type { Branch, Product } from './schemas';

/** Price as shown everywhere: "ETB 148,000". */
export function formatPrice(priceEtb: number): string {
  return `ETB ${priceEtb.toLocaleString('en-US')}`;
}

/** Centimetres per inch. */
const CM_PER_INCH = 2.54;

/** Outer size as shown everywhere: "200 × 95 × 76 cm" (width × depth × height), or in inches
 *  to the nearest half inch: "78.5 × 37.5 × 30 in". */
export function formatSize(p: Product, unit: 'cm' | 'in' = 'cm'): string {
  const d = p.dimensionsCm;
  if (unit === 'cm') return `${d.width} × ${d.depth} × ${d.height} cm`;
  const inch = (cm: number) => String(Math.round((cm / CM_PER_INCH) * 2) / 2);
  return `${inch(d.width)} × ${inch(d.depth)} × ${inch(d.height)} in`;
}

/** Wood as shown everywhere: local name first when there is one, "Wanza (Cordia africana)". */
export function formatWood(p: Product): string {
  return p.wood.localName ? `${p.wood.localName} (${p.wood.species})` : p.wood.species;
}

/** "In stock" or "Made to order". */
export function formatAvailability(p: Product): string {
  return p.availability === 'in-stock' ? 'In stock' : 'Made to order';
}

/** Opening hours as short lines, e.g. "Mon–Sat 09:00–19:00". */
export function formatHours(b: Branch): string[] {
  return b.hours.map((h) => `${h.days} ${h.open}–${h.close}`);
}
