import { stagingPieceSchema, stagingRoomSchema, type StagingPiece } from './schemas';

/**
 * Set dressing for the 3D story (see stagingRoomSchema): the four rooms of the showroom walk and
 * the pieces in them, as 3D models with their sizes and the woods their shaders imitate. Not the
 * client's showrooms or products, and never shown as such: the visible pieces are in
 * products.ts. Each room's coordinates only frame the city finale's camera (frame.ts).
 * Slugs name the model files (public/models/showroom/<slug>.glb).
 */
export const stagingRooms = stagingRoomSchema.array().parse([
  { source: 'staging', slug: 'bole', theme: 'dining', coordinates: { lat: 8.996, lng: 38.787 } },
  {
    source: 'staging',
    slug: 'kazanchis',
    theme: 'living',
    coordinates: { lat: 9.018, lng: 38.764 },
  },
  {
    source: 'staging',
    slug: 'old-airport',
    theme: 'bedroom',
    coordinates: { lat: 8.989, lng: 38.734 },
  },
  { source: 'staging', slug: 'piassa', theme: 'office', coordinates: { lat: 9.036, lng: 38.751 } },
]);

export const stagingPieces = stagingPieceSchema.array().parse([
  {
    source: 'staging',
    slug: 'meskel-dining-table',
    room: 'bole',
    category: 'Dining table',
    wood: { species: 'Cordia africana', localName: 'Wanza' },
    dimensionsCm: { width: 200, depth: 95, height: 76 },
  },
  {
    source: 'staging',
    slug: 'buna-dining-chair',
    room: 'bole',
    category: 'Chair',
    wood: { species: 'Cordia africana', localName: 'Wanza' },
    dimensionsCm: { width: 46, depth: 52, height: 82 },
  },
  {
    source: 'staging',
    slug: 'entoto-bench',
    room: 'bole',
    category: 'Bench',
    wood: { species: 'Juniperus procera', localName: 'Tid' },
    dimensionsCm: { width: 160, depth: 36, height: 45 },
  },
  {
    source: 'staging',
    slug: 'gebeta-sideboard',
    room: 'bole',
    category: 'Sideboard',
    wood: { species: 'Podocarpus falcatus', localName: 'Zigba' },
    dimensionsCm: { width: 244, depth: 52, height: 68 },
  },
  {
    source: 'staging',
    slug: 'mesob-round-table',
    room: 'bole',
    category: 'Round table',
    wood: { species: 'Cordia africana', localName: 'Wanza' },
    dimensionsCm: { width: 80, depth: 80, height: 75 },
  },
  {
    source: 'staging',
    slug: 'sheba-three-seat-sofa',
    room: 'kazanchis',
    category: 'Sofa',
    wood: { species: 'Eucalyptus globulus', localName: 'Bahir zaf' },
    dimensionsCm: { width: 214, depth: 92, height: 80 },
  },
  {
    source: 'staging',
    slug: 'koso-lounge-chair',
    room: 'kazanchis',
    category: 'Armchair',
    wood: { species: 'Cordia africana', localName: 'Wanza' },
    dimensionsCm: { width: 82, depth: 99, height: 102 },
  },
  {
    source: 'staging',
    slug: 'tej-coffee-table',
    room: 'kazanchis',
    category: 'Coffee table',
    wood: { species: 'Juniperus procera', localName: 'Tid' },
    dimensionsCm: { width: 110, depth: 60, height: 40 },
  },
  {
    source: 'staging',
    slug: 'gojo-shelf',
    room: 'kazanchis',
    category: 'Shelving',
    wood: { species: 'Podocarpus falcatus', localName: 'Zigba' },
    dimensionsCm: { width: 90, depth: 35, height: 190 },
  },
  {
    source: 'staging',
    slug: 'wof-queen-bed',
    room: 'old-airport',
    category: 'Bed',
    wood: { species: 'Cordia africana', localName: 'Wanza' },
    dimensionsCm: { width: 168, depth: 212, height: 95 },
  },
  {
    source: 'staging',
    slug: 'chereka-nightstand',
    room: 'old-airport',
    category: 'Bedside table',
    wood: { species: 'Cordia africana', localName: 'Wanza' },
    dimensionsCm: { width: 55, depth: 45, height: 55 },
  },
  {
    source: 'staging',
    slug: 'tibeb-wardrobe',
    room: 'old-airport',
    category: 'Wardrobe',
    wood: { species: 'Podocarpus falcatus', localName: 'Zigba' },
    dimensionsCm: { width: 140, depth: 60, height: 205 },
  },
  {
    source: 'staging',
    slug: 'abeba-dresser',
    room: 'old-airport',
    category: 'Chest of drawers',
    wood: { species: 'Juniperus procera', localName: 'Tid' },
    dimensionsCm: { width: 110, depth: 48, height: 84 },
  },
  {
    source: 'staging',
    slug: 'piassa-writing-desk',
    room: 'piassa',
    category: 'Desk',
    wood: { species: 'Quercus robur', localName: 'Oak (imported)' },
    dimensionsCm: { width: 113, depth: 71, height: 80 },
  },
  {
    source: 'staging',
    slug: 'mercato-office-chair',
    room: 'piassa',
    category: 'Chair',
    wood: { species: 'Cordia africana', localName: 'Wanza' },
    dimensionsCm: { width: 56, depth: 54, height: 84 },
  },
  {
    source: 'staging',
    slug: 'arada-bookcase',
    room: 'piassa',
    category: 'Bookcase',
    wood: { species: 'Podocarpus falcatus', localName: 'Zigba' },
    dimensionsCm: { width: 108, depth: 37, height: 156 },
  },
]);

/** A staging piece's label on screen: its kind ("Dining table"), never a product name. */
export function pieceKind(p: Pick<StagingPiece, 'category'>): string {
  return p.category.charAt(0).toUpperCase() + p.category.slice(1);
}
