import { brandSchema, type Brand } from './schemas';

/**
 * Maika Furniture (client mode). Taken from their own material only (assets-src/maika): the
 * showroom sign (frames 22, 48: "Maika Furniture, since 1987") and their flyer (frame 77:
 * "Furniture & interior design", "Designed for comfort, built for life", an Ethiopian +251
 * number). Anything not seen there is a FILL marker (fill.ts) until Maika supplies it.
 * noindex stays on until `signedOff` is true.
 */
export const brand: Brand = brandSchema.parse({
  source: 'client',
  signedOff: false,
  name: 'Maika Furniture',
  wordmark: 'Maika',
  wordmarkSub: 'Furniture',
  // No master file yet: src/ui/MaikaLogo.tsx is a faithful redraw from the sign and flyer,
  // to be checked against Maika's own logo file when it arrives.
  logo: '[[FILL: Maika logo file]]',
  tagline: 'Designed for comfort, built for life.',
  // "since 1987" on the showroom sign (frames 22, 48).
  founded: 1987,
  voice:
    'Warm, assured and plain: style, quality and comfort for everyday life, in the words of their own flyer.',
  // The map is Addis Ababa; the flyer only shows Ethiopia (+251) and an Amharic showroom name.
  city: {
    name: '[[FILL: city (Addis Ababa?)]]',
    country: 'Ethiopia',
    center: { lat: 9.0108, lng: 38.7613 },
  },
  contact: {
    email: '[[FILL: email]]',
    site: '[[FILL: website]]',
    phoneDisplay: '[[FILL: phone]]',
    phoneIsDemo: true,
    // No endpoint yet: the form sends nothing (src/app/actions.ts).
    formEndpoint: 'stub',
    socials: '[[FILL: social links]]',
  },
});
