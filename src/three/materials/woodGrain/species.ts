import { DEFAULT_WOOD_PRESET, type WoodPresetId } from './config';

/**
 * Maps a product's botanical species (src/content/products.ts, wood.species) to a grain preset,
 * so the client's species comes from content, not shader code. Species without a dedicated preset
 * use the closest-looking one until a preset is tuned for them.
 */
const SPECIES_TO_PRESET: { match: RegExp; preset: WoodPresetId }[] = [
  { match: /^cordia\b/i, preset: 'wanza' },
  { match: /^juglans\b/i, preset: 'walnut' },
  { match: /^quercus\b/i, preset: 'oak' },
  // Approximations until tuned presets exist:
  { match: /^juniperus\b/i, preset: 'wanza' },
  { match: /^podocarpus\b/i, preset: 'wanza' },
  { match: /^eucalyptus\b/i, preset: 'walnut' },
];

export function presetForSpecies(species: string | undefined): WoodPresetId {
  if (!species) return DEFAULT_WOOD_PRESET;
  return SPECIES_TO_PRESET.find((s) => s.match.test(species.trim()))?.preset ?? DEFAULT_WOOD_PRESET;
}
