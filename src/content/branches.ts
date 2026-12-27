import { brand } from './brand';
import { known } from './fill';
import { branchSchema, type Branch } from './schemas';

/**
 * Maika's showrooms (client mode). Their flyer names one showroom ("Visit our showroom"); its
 * name, place and hours are still to come, and whether there are others.
 */
export const branches: Branch[] = branchSchema.array().parse([
  {
    source: 'client',
    slug: 'showroom',
    name: '[[FILL: showroom name]]',
    area: '[[FILL: showroom area]]',
    address: '[[FILL: showroom address]]',
    coordinates: '[[FILL: showroom location (lat, lng)]]',
    hours: '[[FILL: opening hours]]',
  },
]);

/** A showroom whose location is known: it glows on the city map and gets directions. */
export type MappedBranch = Branch & { coordinates: { lat: number; lng: number } };

/** The showrooms with a known location, in branches.ts order (none until Maika's arrive). */
export const mappedBranches: MappedBranch[] = branches.filter(
  (b): b is MappedBranch => known(b.coordinates) !== null,
);

/** A showroom's name as shown: its own, or "Maika Furniture showroom" while that is unknown. */
export function branchName(b: Pick<Branch, 'name'>): string {
  return known(b.name) ?? `${brand.name} showroom`;
}
