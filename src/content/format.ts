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

/** Ethiopic numerals: ones ፩–፱ and tens ፲–፺ (U+1369 to U+137B). */
const ETHIOPIC_ONES = ['', '፩', '፪', '፫', '፬', '፭', '፮', '፯', '፰', '፱'];
const ETHIOPIC_TENS = ['', '፲', '፳', '፴', '፵', '፶', '፷', '፸', '፹', '፺'];
/** ፻, hundred. */
const ETHIOPIC_HUNDRED = '፻';

/** Two Ethiopic digits for 1..99 ("" for 0). */
const pair = (n: number) => ETHIOPIC_TENS[Math.floor(n / 10)]! + ETHIOPIC_ONES[n % 10]!;

/**
 * A whole number 1..9999 in Ethiopic numerals: 1 "፩", 12 "፲፪", 100 "፻", 2019 "፳፻፲፱". The
 * Ethiopic system has no zero; the hundreds group drops a leading ፩ (100 is ፻, not ፩፻).
 */
export function ethiopicNumeral(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 9999) throw new RangeError(`not 1..9999: ${n}`);
  const high = Math.floor(n / 100);
  const low = n % 100;
  if (high === 0) return pair(low);
  return (high === 1 ? '' : pair(high)) + ETHIOPIC_HUNDRED + pair(low);
}

/** Month of the Ethiopian new year, Meskerem 1 (September, 0-based). */
const NEW_YEAR_MONTH = 8;
/**
 * The Ethiopian calendar year for a date: 2019 for most of 2026 after 11 September, 2018 before.
 * The new year is 12 September when the next Gregorian year is a leap year.
 */
export function ethiopianYear(date: Date): number {
  const y = date.getUTCFullYear();
  const nextIsLeap = (y + 1) % 4 === 0 && ((y + 1) % 100 !== 0 || (y + 1) % 400 === 0);
  const newYear = Date.UTC(y, NEW_YEAR_MONTH, nextIsLeap ? 12 : 11);
  return date.getTime() >= newYear ? y - 7 : y - 8;
}
