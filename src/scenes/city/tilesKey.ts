/** The browser key for Google's Map Tiles API (Photorealistic 3D Tiles), from
 *  NEXT_PUBLIC_GOOGLE_MAPS_API_KEY at build time. It ships to the browser by design: restrict it
 *  to the site's HTTP referrers and to the Map Tiles API in Google Cloud. Empty: no key, the
 *  stand-in city. Kept apart from GoogleTiles.tsx so the tiles code loads only with a key. */
export const GOOGLE_TILES_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';
export const hasGoogleTiles = GOOGLE_TILES_KEY.length > 0;
