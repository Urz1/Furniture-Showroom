import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { collections } from '@/content/collections';
import { PieceImage } from './PieceImage';

describe('PieceImage', () => {
  const image = collections[0]!.photos[0]!;
  const html = renderToStaticMarkup(
    createElement(PieceImage, { image, sizes: '(min-width: 900px) 30vw, 50vw' }),
  );

  it('offers AVIF then WebP with every width, lazy, sized, with alt text', () => {
    expect(html.indexOf('image/avif')).toBeLessThan(html.indexOf('image/webp'));
    expect(html).toMatch(/-480\.avif 480w/);
    expect(html).toContain(`alt="${image.alt}"`);
    expect(html).toContain('loading="lazy"');
    expect(html).toMatch(/width="\d+" height="\d+"/);
  });

  it('paints the blur placeholder and crops around the focal point', () => {
    expect(html).toContain('data:image/webp;base64,');
    expect(html).toContain('object-fit:cover');
    expect(html).toContain(`object-position:${image.focal.x * 100}% ${image.focal.y * 100}%`);
  });

  it('fills a grid cell when asked', () => {
    const fill = renderToStaticMarkup(
      createElement(PieceImage, { image, sizes: '50vw', aspect: 'fill' }),
    );
    expect(fill).toContain('height:100%');
    expect(fill).not.toContain('aspect-ratio');
  });
});
