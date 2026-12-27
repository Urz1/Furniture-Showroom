import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { products } from '@/content/products';
import { PieceImage } from './PieceImage';

describe('PieceImage', () => {
  const image = products[0]!.images[0]!;
  const html = renderToStaticMarkup(
    createElement(PieceImage, { image, sizes: '(min-width: 900px) 30vw, 50vw' }),
  );

  it('offers AVIF then WebP with every width, lazy, sized, with alt text', () => {
    expect(html.indexOf('image/avif')).toBeLessThan(html.indexOf('image/webp'));
    expect(html).toMatch(/-360\.avif 360w/);
    expect(html).toContain(`alt="${image.alt}"`);
    expect(html).toContain('loading="lazy"');
    expect(html).toMatch(/width="\d+" height="\d+"/);
  });

  it('paints the blur placeholder and keeps the whole frame (logo) by default', () => {
    expect(html).toContain('data:image/webp;base64,');
    expect(html).toContain('object-fit:contain');
  });
});
