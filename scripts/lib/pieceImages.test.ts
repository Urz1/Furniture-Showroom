import { describe, expect, it } from 'vitest';
import { outputName, srcSet, stemOf } from '../../src/content/images';
import { PIECE_IMAGES, widthsFor } from './pieceImages';

describe('piece image pipeline', () => {
  it('never upscales, and adds the source width between two steps', () => {
    expect(widthsFor(2400)).toEqual([480, 800, 1200, 1600, 2400]);
    expect(widthsFor(1000)).toEqual([480, 800, 1000]);
    expect(widthsFor(300)).toEqual([300]);
    expect(widthsFor(3000)).toEqual([480, 800, 1200, 1600, 2400]);
  });

  it('names outputs from the source', () => {
    expect(stemOf('stock/living-1.jpg')).toBe('living-1');
    expect(outputName('living-1', 800, 'avif')).toBe('living-1-800.avif');
    expect(srcSet('x', [480, 800], 'webp')).toBe(
      '/images/pieces/x-480.webp 480w, /images/pieces/x-800.webp 800w',
    );
  });

  it('keeps the story stills among the extras', () => {
    expect(PIECE_IMAGES.extra).toEqual([
      'stills/forest.png',
      'stills/workshop.png',
      'stills/table.png',
    ]);
  });
});
