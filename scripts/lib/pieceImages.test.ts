import { describe, expect, it } from 'vitest';
import { outputName, srcSet, stemOf } from '../../src/content/images';
import { hdUsable, PIECE_IMAGES, widthsFor } from './pieceImages';

describe('piece image pipeline', () => {
  it('never upscales and keeps 1x/2x steps', () => {
    expect(widthsFor(540)).toEqual([360, 540]);
    expect(widthsFor(2160)).toEqual([360, 720, 1080, 1440]);
    expect(widthsFor(300)).toEqual([300]);
    expect(widthsFor(1440)).toEqual([360, 720, 1080, 1440]);
  });

  it('uses an HD copy only with the same crop and more pixels', () => {
    const frame = { width: 540, height: 961 };
    expect(hdUsable(frame, { width: 2160, height: 3844 })).toBe(true);
    // A copy that still has the caption the frame cut off is taller: rejected.
    expect(hdUsable({ width: 540, height: 796 }, { width: 2160, height: 3844 })).toBe(false);
    expect(hdUsable(frame, { width: 540, height: 961 })).toBe(false);
  });

  it('names outputs from the source frame', () => {
    expect(stemOf('maika/05-ottoman-coffee-table-closeup.png')).toBe(
      '05-ottoman-coffee-table-closeup',
    );
    expect(outputName('05-x', 720, 'avif')).toBe('05-x-720.avif');
    expect(srcSet('05-x', [360, 720], 'webp')).toBe(
      '/images/maika/05-x-360.webp 360w, /images/maika/05-x-720.webp 720w',
    );
  });

  it('keeps the hero frames among the extras', () => {
    expect(PIECE_IMAGES.extra).toContain('maika/48-maika-sign-full-showroom-hero.png');
    expect(PIECE_IMAGES.extra).toContain('maika/22-maika-sign-showroom-entrance-hero.png');
  });
});
