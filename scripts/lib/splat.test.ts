import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { agx, linearToSrgb, srgbToLinear } from './agx';
import { downsample, readHdr, shIrradiance, shProject, writeHdr } from './hdr';
import {
  basisToQuat,
  cropBox,
  decimate,
  emptyCloud,
  readPly,
  sigmoid,
  spzCount,
  writePly,
} from './splat';

function cloud(n: number) {
  const c = emptyCloud(n);
  for (let i = 0; i < n; i++) {
    c.positions.set([i, i * 0.5, -i], i * 3);
    c.scales.set([-4 + i * 0.1, -4, -6], i * 3);
    c.rotations.set([1, 0, 0, 0], i * 4);
    c.opacities[i] = i - n / 2;
    c.colours.set([0.1 * i, 0, -0.1], i * 3);
  }
  return c;
}

describe('splat clouds', () => {
  it('round-trips through a 3DGS .ply', () => {
    const c = cloud(5);
    const back = readPly(writePly(c));
    expect(back.count).toBe(5);
    expect(Array.from(back.positions)).toEqual(Array.from(c.positions));
    expect(Array.from(back.rotations)).toEqual(Array.from(c.rotations));
    expect(back.opacities[4]).toBeCloseTo(c.opacities[4]!, 6);
  });

  it('rejects a plain point cloud', () => {
    const ply = new TextEncoder().encode(
      'ply\nformat binary_little_endian 1.0\nelement vertex 1\nproperty float x\nproperty float y\nproperty float z\nend_header\n\0\0\0\0\0\0\0\0\0\0\0\0',
    );
    expect(() => readPly(ply)).toThrow(/missing/);
  });

  it('crops to a box', () => {
    expect(cropBox(cloud(10), [-1, -1, -3.5], [3.5, 3, 1]).count).toBe(4);
  });

  it('keeps the most visible splats and grows them to cover', () => {
    const c = cloud(8);
    const d = decimate(c, 2);
    expect(d.count).toBe(2);
    // The two most opaque, largest splats survive.
    expect(sigmoid(d.opacities[0]!)).toBeGreaterThan(0.9);
    // In-plane axes grow by log(sqrt(8/2)); the thin axis does not.
    expect(d.scales[2]).toBeCloseTo(-6, 6);
    expect(d.scales[1]).toBeCloseTo(-4 + Math.log(2), 6);
  });

  it('turns a tangent frame into a unit quaternion', () => {
    expect(basisToQuat([1, 0, 0], [0, 1, 0], [0, 0, 1])).toEqual([1, 0, 0, 0]);
    // 90 degrees about z: x -> y.
    const [w, , , z] = basisToQuat([0, 1, 0], [-1, 0, 0], [0, 0, 1]);
    expect(w).toBeCloseTo(Math.SQRT1_2, 6);
    expect(z).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it('reads the splat count from an .spz header', () => {
    const header = new Uint8Array(16);
    const v = new DataView(header.buffer);
    v.setUint32(0, 0x5053474e, true);
    v.setUint32(4, 2, true);
    v.setUint32(8, 1234, true);
    expect(spzCount(gzipSync(header))).toBe(1234);
  });
});

describe('HDR and lighting', () => {
  it('round-trips RGBE and downsamples by averaging', () => {
    const img = { width: 4, height: 2, data: new Float32Array(24).map((_, i) => (i % 3) + 0.5) };
    const back = readHdr(writeHdr(img));
    expect(back.width).toBe(4);
    expect(back.data[1]).toBeCloseTo(1.5, 1);
    const small = downsample(back, 2);
    expect(small.width).toBe(2);
    expect(small.data[2]).toBeCloseTo(2.5, 1);
  });

  it('gives a uniform white sky an irradiance / pi of 1 for any normal', () => {
    const sky = { width: 64, height: 32, data: new Float32Array(64 * 32 * 3).fill(1) };
    const sh = shProject(sky);
    const out = [0, 0, 0];
    for (const n of [
      [0, 1, 0],
      [1, 0, 0],
      [0, -1, 0],
    ]) {
      shIrradiance(sh, n, out);
      expect(out[0]).toBeCloseTo(1, 1);
    }
  });
});

describe('AgX port', () => {
  it('maps black to black, is monotonic and stays in 0..1', () => {
    expect(agx([0, 0, 0])[0]).toBeLessThan(0.01);
    let prev = -1;
    for (const x of [0.01, 0.05, 0.18, 0.5, 1, 4, 16]) {
      const v = agx([x, x, x])[1];
      expect(v).toBeGreaterThan(prev);
      expect(v).toBeLessThanOrEqual(1);
      prev = v;
    }
  });

  it('decodes and encodes sRGB symmetrically', () => {
    for (const x of [0, 0.02, 0.5, 1]) expect(linearToSrgb(srgbToLinear(x))).toBeCloseTo(x, 6);
  });
});
