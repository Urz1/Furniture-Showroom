import { known } from './fill';
import type { Branch, Product } from './schemas';

/** Price as shown everywhere: "ETB 148,000", or null while it is still a FILL marker. */
export function formatPrice(priceEtb: Product['priceEtb']): string | null {
  const v = known(priceEtb);
  return v === null ? null : `ETB ${v.toLocaleString('en-US')}`;
}

/** Centimetres per inch. */
const CM_PER_INCH = 2.54;

/** Outer size as shown everywhere: "200 × 95 × 76 cm" (width × depth × height), or in inches
 *  to the nearest half inch: "78.5 × 37.5 × 30 in". Null while unknown. */
export function formatSize(
  p: Pick<Product, 'dimensionsCm'>,
  unit: 'cm' | 'in' = 'cm',
): string | null {
  const d = known(p.dimensionsCm);
  if (!d) return null;
  if (unit === 'cm') return `${d.width} × ${d.depth} × ${d.height} cm`;
  const inch = (cm: number) => String(Math.round((cm / CM_PER_INCH) * 2) / 2);
  return `${inch(d.width)} × ${inch(d.depth)} × ${inch(d.height)} in`;
}

/** Wood as shown everywhere: local name first when there is one, "Wanza (Cordia africana)".
 *  Null while unknown. */
export function formatWood(p: Pick<Product, 'wood'>): string | null {
  const w = known(p.wood);
  if (!w) return null;
  return w.localName ? `${w.localName} (${w.species})` : w.species;
}

/** "In stock" or "Made to order", or null while unknown. */
export function formatAvailability(p: Pick<Product, 'availability'>): string | null {
  const a = known(p.availability);
  if (!a) return null;
  return a === 'in-stock' ? 'In stock' : 'Made to order';
}

/** Opening hours as short lines, e.g. "Mon–Sat 09:00–19:00" (none while unknown). */
export function formatHours(b: Pick<Branch, 'hours'>): string[] {
  const h = known(b.hours);
  return h ? h.map((x) => `${x.days} ${x.open}–${x.close}`) : [];
}
