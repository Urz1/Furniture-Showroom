import { describe, expect, it } from 'vitest';
import { FrameSequence, type FrameSequenceIO } from './FrameSequence';
import type { SequenceManifest } from './manifest';
import {
  decodeWindow,
  decodedCapacity,
  evictFarthest,
  frameForProgress,
  nearestAvailable,
  progressiveOrder,
} from './schedule';

describe('frame schedule', () => {
  it('maps progress to frames, clamped', () => {
    expect(frameForProgress(0, 100)).toBe(0);
    expect(frameForProgress(1, 100)).toBe(99);
    expect(frameForProgress(0.5, 101)).toBe(50);
    expect(frameForProgress(-1, 10)).toBe(0);
    expect(frameForProgress(Number.NaN, 10)).toBe(0);
  });

  it('fetches every 8th frame first, then refines, covering every frame once', () => {
    const order = progressiveOrder(33, 8);
    expect(order.slice(0, 5)).toEqual([0, 8, 16, 24, 32]);
    expect(order.slice(5, 9)).toEqual([4, 12, 20, 28]);
    expect(new Set(order).size).toBe(33);
    expect(order).toHaveLength(33);
    // The last frame is in the first pass even when it is off the stride.
    expect(progressiveOrder(30, 8).slice(0, 5)).toEqual([0, 8, 16, 24, 29]);
  });

  it('finds the nearest available frame, preferring the direction of travel on ties', () => {
    const has = (i: number) => i === 4 || i === 8;
    expect(nearestAvailable(6, 10, has, 1)).toBe(8);
    expect(nearestAvailable(6, 10, has, -1)).toBe(4);
    expect(nearestAvailable(5, 10, has, 1)).toBe(4);
    expect(nearestAvailable(3, 10, () => false)).toBe(-1);
  });

  it('keeps frames behind the playhead when moving, so reverse is smooth', () => {
    const fwd = decodeWindow(50, 100, 21, 1);
    expect(fwd).toHaveLength(21);
    expect(fwd[0]).toBe(50);
    const ahead = fwd.filter((i) => i > 50).length;
    const behind = fwd.filter((i) => i < 50).length;
    expect(ahead).toBe(13);
    expect(behind).toBe(7);
    const back = decodeWindow(50, 100, 21, -1);
    expect(back.filter((i) => i < 50)).toHaveLength(13);
    const still = decodeWindow(50, 100, 21, 0);
    expect(still.filter((i) => i < 50)).toHaveLength(10);
  });

  it('gives slots past the end of the sequence to the other side', () => {
    const w = decodeWindow(98, 100, 11, 1);
    expect(w).toHaveLength(11);
    expect(new Set(w).size).toBe(11);
    expect(Math.max(...w)).toBe(99);
    expect(Math.min(...w)).toBe(89);
  });

  it('sizes the decoded cache from memory', () => {
    expect(decodedCapacity(1920, 1080, 256 * 2 ** 20)).toBe(32);
    expect(decodedCapacity(10000, 10000, 1)).toBe(2);
  });

  it('evicts the farthest frames first and never a kept one', () => {
    const entries = new Map([
      [0, 10],
      [5, 10],
      [9, 10],
      [10, 10],
    ]);
    expect(evictFarthest(entries, 40, 9, new Set())).toEqual([]);
    expect(evictFarthest(entries, 20, 9, new Set())).toEqual([0, 5]);
    expect(evictFarthest(entries, 20, 9, new Set([0]))).toEqual([5, 10]);
  });
});

function manifest(frameCount: number): SequenceManifest {
  const tier = { width: 4, height: 4, formats: ['avif' as const], bytes: { avif: 0 } };
  return {
    id: 'test',
    fps: 24,
    frameCount,
    digits: 4,
    grey: false,
    tiers: { low: tier, medium: tier, high: tier },
    source: 'test',
  };
}

/** Fake IO: fetches resolve on the next tick, bitmaps record closing. */
function fakeIO() {
  const fetched: number[] = [];
  const closed: number[] = [];
  const io: FrameSequenceIO = {
    fetchBlob: async (url) => {
      const i = Number(/(\d+)\.avif$/.exec(url)![1]);
      fetched.push(i);
      await Promise.resolve();
      return new Blob([String(i)]);
    },
    decode: async (blob) => {
      const i = Number(await blob.text());
      return { close: () => closed.push(i), width: 4, height: 4 } as unknown as ImageBitmap;
    },
  };
  return { io, fetched, closed };
}

const settle = async () => {
  for (let k = 0; k < 50; k++) await new Promise((r) => setTimeout(r, 0));
};

describe('FrameSequence', () => {
  it('shows a frame near the playhead while scrubbing both ways, within the caps', async () => {
    const { io, closed } = fakeIO();
    const seq = new FrameSequence(manifest(64), {
      base: '/s',
      tier: 'high',
      io,
      // 8 decoded frames of 4x4 px.
      config: { decodedCapMB: (8 * 4 * 4 * 4) / 2 ** 20, encodedCapMB: 1 },
    });
    await settle();
    expect(seq.current()).not.toBeNull();
    for (const target of [10, 40, 63, 20, 0]) {
      seq.setFrame(target);
      await settle();
      seq.current();
      expect(seq.shownIndex).toBe(target);
      expect(seq.stats.decoded).toBeLessThanOrEqual(8);
    }
    expect(closed.length).toBeGreaterThan(0);
    seq.dispose();
    expect(seq.stats.decoded).toBe(0);
  });

  it('fetches the coarse pass before the fine frames when idle', async () => {
    const { io, fetched } = fakeIO();
    const seq = new FrameSequence(manifest(64), {
      base: '/s',
      tier: 'low',
      io,
      config: { decodedCapMB: (3 * 4 * 4 * 4) / 2 ** 20, fetchConcurrency: 1 },
    });
    await settle();
    // Window (frames 0 and 1; one slot is kept for the frame on screen) first, then every 8th.
    expect(fetched.slice(0, 2)).toEqual([0, 1]);
    expect(fetched.slice(2, 9)).toEqual([8, 16, 24, 32, 40, 48, 56]);
    seq.dispose();
  });
});
