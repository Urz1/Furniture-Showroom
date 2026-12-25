import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bevelledBar, type BarAxis } from './bevel';

describe('bevelledBar', () => {
  const size = [0.32, 0.045, 2.1] as const;

  it.each<BarAxis>(['x', 'y', 'z'])('fills exactly its box along %s', (axis) => {
    const g = bevelledBar(size, axis, 0.002);
    const box = g.boundingBox!;
    const s = box.getSize(new Vector3());
    expect(s.x).toBeCloseTo(size[0], 6);
    expect(s.y).toBeCloseTo(size[1], 6);
    expect(s.z).toBeCloseTo(size[2], 6);
  });

  it.each<BarAxis>(['x', 'y', 'z'])('faces every triangle outward along %s', (axis) => {
    const g = bevelledBar(size, axis, 0.002);
    const p = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const n = new Vector3();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      const face = b.clone().sub(a).cross(c.clone().sub(a));
      if (face.lengthSq() < 1e-14) continue;
      n.fromBufferAttribute(nrm, i);
      // Winding agrees with the stored normal, and both point away from the centre.
      expect(face.dot(n)).toBeGreaterThan(0);
      expect(a.clone().add(b).add(c).dot(n)).toBeGreaterThan(0);
    }
  });

  it('keeps the radius inside the thin side', () => {
    const g = bevelledBar([0.1, 0.01, 1], 'z', 0.05);
    expect(g.boundingBox!.getSize(new Vector3()).y).toBeCloseTo(0.01, 6);
  });
});
