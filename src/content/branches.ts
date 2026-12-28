import { brand } from './brand';
import { known } from './fill';
import { branchSchema, type Branch } from './schemas';

/**
 * Maika's showrooms (client mode), from the three Google Maps links Maika sent (2026-12-28):
 * the listing "Maika Furniture", the listing "Maika Furniture | Ayat branch", and a dropped pin
 * the client confirmed is another showroom. Coordinates are the listings' own pins. Names,
 * addresses and hours that the links do not give stay FILL markers.
 */
export const branches: Branch[] = branchSchema.array().parse([
  {
    source: 'client',
    // Google listing "Maika Furniture": https://maps.app.goo.gl/MzgjVcSrzBVr5H7w9
    slug: 'showroom',
    name: 'Maika Furniture',
    area: '[[FILL: showroom area]]',
    address: '[[FILL: showroom address]]',
    coordinates: { lat: 9.0192091, lng: 38.8169329 },
    hours: '[[FILL: opening hours]]',
  },
  {
    source: 'client',
    // A dropped pin (no listing): https://maps.app.goo.gl/jYur5NCoz6S2YJ149
    slug: 'showroom-2',
    name: '[[FILL: second showroom name]]',
    area: '[[FILL: second showroom area]]',
    address: '[[FILL: second showroom address]]',
    coordinates: { lat: 9.017088, lng: 38.825022 },
    hours: '[[FILL: opening hours]]',
  },
  {
    source: 'client',
    // Google listing "Maika Furniture | Ayat branch": https://maps.app.goo.gl/9C47uqfEMysLc1Ya6
    slug: 'ayat',
    name: 'Ayat branch',
    area: 'Ayat',
    address: '[[FILL: Ayat branch address]]',
    coordinates: { lat: 9.010686, lng: 38.8774462 },
    hours: '[[FILL: opening hours]]',
  },
]);

/** A showroom whose location is known: it glows on the city map and gets directions. */
export type MappedBranch = Branch & { coordinates: { lat: number; lng: number } };

/** The showrooms with a known location, in branches.ts order. */
export const mappedBranches: MappedBranch[] = branches.filter(
  (b): b is MappedBranch => known(b.coordinates) !== null,
);

/** A showroom's name as shown: its own, or "Maika Furniture showroom" while that is unknown. */
export function branchName(b: Pick<Branch, 'name'>): string {
  return known(b.name) ?? `${brand.name} showroom`;
}
