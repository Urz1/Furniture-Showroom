import { brandSchema, type Brand } from './schemas';

/**
 * Demo brand (CLAUDE.md, Demo mode). "Tid" is the Amharic name for the African juniper
 * (Juniperus procera). Name checked against a web search in Stage 1: no furniture company uses it.
 */
export const brand: Brand = brandSchema.parse({
  source: 'demo',
  name: 'Tidwood',
  wordmark: 'Tidwood',
  tagline: 'From the tree to your table.',
  voice: 'Quiet, warm and plain-spoken, like a carpenter explaining their work.',
  city: { name: 'Addis Ababa', country: 'Ethiopia', center: { lat: 9.0108, lng: 38.7613 } },
  contact: {
    email: 'hello@example.com',
    site: 'https://www.example.com',
    phoneDisplay: '+251 ... (demo)',
    phoneIsDemo: true,
    formEndpoint: 'stub',
    // Demo handles: shown as text, never linked (they could belong to someone real).
    socials: [
      { label: 'Instagram', handle: '@tidwood (demo)', url: null },
      { label: 'Facebook', handle: 'Tidwood (demo)', url: null },
    ],
  },
});
