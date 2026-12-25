import { describe, expect, it } from 'vitest';
import { clampWidths, digitsFor, ffmpegArgs, parseArgs, tierHeight } from './sequence';

describe('encode-sequence helpers', () => {
  it('parses options', () => {
    const o = parseArgs([
      'clip.mp4',
      '--id',
      'dust',
      '--fps',
      '25',
      '--grey',
      '--formats',
      'avif,webp',
    ]);
    expect(o).toMatchObject({ input: 'clip.mp4', id: 'dust', fps: 25, grey: true });
    expect(o.formats).toEqual(['avif', 'webp']);
    expect(() => parseArgs(['clip.mp4'])).toThrow(/usage/);
    expect(() => parseArgs(['clip.mp4', '--id', 'Bad Name'])).toThrow(/--id/);
    expect(() => parseArgs(['clip.mp4', '--id', 'a', '--formats', 'gif'])).toThrow(/formats/);
  });

  it('keeps the aspect with even heights and never upscales', () => {
    expect(tierHeight(1280, 1920, 1080)).toBe(720);
    expect(tierHeight(854, 1920, 1080)).toBe(480);
    expect(clampWidths({ low: 854, medium: 1280, high: 1920 }, 1280)).toEqual({
      low: 854,
      medium: 1280,
      high: 1280,
    });
  });

  it('builds the ffmpeg filter chain in order', () => {
    const o = parseArgs([
      'in.mp4',
      '--id',
      'a',
      '--fps',
      '24',
      '--crop',
      '100:50:0:0',
      '--grey',
      '--start',
      '2',
      '--duration',
      '3',
    ]);
    const args = ffmpegArgs(o, 'out/%06d.png', 1920);
    expect(args.slice(args.indexOf('-ss'), args.indexOf('-ss') + 2)).toEqual(['-ss', '2']);
    expect(args[args.indexOf('-vf') + 1]).toBe(
      "crop=100:50:0:0,fps=24,scale='min(iw,1920)':-2:flags=lanczos,format=gray",
    );
    expect(args.at(-1)).toBe('out/%06d.png');
  });

  it('pads frame names to at least four digits', () => {
    expect(digitsFor(10)).toBe(4);
    expect(digitsFor(12001)).toBe(5);
  });
});
