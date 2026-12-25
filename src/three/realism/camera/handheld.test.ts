import { describe, expect, it } from 'vitest';
import { HANDHELD } from '../config';
import { detrend, parseCameraTrack, sampleTrack, syntheticDrift } from './handheld';

const out = new Float32Array(6);

describe('hand-held drift', () => {
  it('stays within the configured peaks and is smooth', () => {
    let prev = Array.from(syntheticDrift(0, 1, out));
    for (let t = 0.01; t < 60; t += 0.01) {
      const v = Array.from(syntheticDrift(t, 1, out));
      expect(Math.abs(v[0]!)).toBeLessThanOrEqual(HANDHELD.positionMm[0] / 1000 + 1e-9);
      expect(Math.abs(v[4]!)).toBeLessThanOrEqual((HANDHELD.rotationDeg[1] * Math.PI) / 180 + 1e-9);
      // 10 ms apart: steps under 0.002 degrees (slow drift, no jitter).
      expect(Math.abs(v[4]! - prev[4]!)).toBeLessThan(3e-5);
      prev = v;
    }
    expect(Array.from(syntheticDrift(3, 0, out)).every((v) => v === 0)).toBe(true);
  });

  it('parses CSV tracks, converts degrees and removes the operator move', () => {
    // A slow pan (ry ramps 0 -> 20 degrees over 10 s) plus a 3 Hz shake on rx.
    const rows = ['time,tx,ty,tz,rx,ry,rz'];
    for (let i = 0; i <= 240; i++) {
      const t = i / 24;
      rows.push(`${t},0,0,0,${0.2 * Math.sin(2 * Math.PI * 3 * t)},${2 * t},0`);
    }
    const track = parseCameraTrack(rows.join('\n'));
    expect(track.count).toBe(241);
    // Away from the ends, the pan is gone and the shake is kept (in radians).
    const mid = 120;
    expect(Math.abs(track.samples[mid * 6 + 4]!)).toBeLessThan(1e-3);
    let peak = 0;
    for (let i = 60; i < 180; i++) peak = Math.max(peak, Math.abs(track.samples[i * 6 + 3]!));
    expect(peak).toBeGreaterThan(0.0025);
    expect(peak).toBeLessThan(0.004);
  });

  it('parses JSON tracks', () => {
    const frames = Array.from({ length: 48 }, (_, i) => [0.001 * Math.sin(i), 0, 0, 0, 0, 0]);
    const track = parseCameraTrack(JSON.stringify({ fps: 24, frames }));
    expect(track.count).toBe(48);
    expect(track.rate).toBe(24);
  });

  it('loops seamlessly', () => {
    const samples = new Float32Array(97 * 6);
    for (let i = 0; i < 97; i++) samples[i * 6] = Math.sin(i * 0.37) + i * 0.01;
    const track = detrend({ rate: 24, samples, count: 97 }, 0.5);
    const duration = 96 / 24;
    const period = duration - Math.min(HANDHELD.loopCrossfade, duration / 3);
    const a = sampleTrack(track, period - 1e-4, 1, new Float32Array(6))[0]!;
    const b = sampleTrack(track, period + 1e-4, 1, new Float32Array(6))[0]!;
    expect(Math.abs(a - b)).toBeLessThan(0.01);
  });

  it('rejects tracks without a time base', () => {
    expect(() => parseCameraTrack('tx,ty\n1,2\n3,4\n5,6\n7,8')).toThrow(/time or frame/);
  });
});
