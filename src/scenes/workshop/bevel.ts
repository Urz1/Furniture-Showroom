/**
 * Bevelled bars for the plank and the table parts: a box whose long edges are eased with a small
 * radius (as a planed board's arrises are), and whose sawn ends stay crisp. One rounded-rectangle
 * profile swept along the bar's long axis, with smooth normals on the rounds, so highlights roll
 * over the edges instead of breaking on a razor line. Centred on the origin, like BoxGeometry.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';

export type BarAxis = 'x' | 'y' | 'z';

/** Cross-section axes (u, v) for each long axis, with u x v = axis (outward winding). */
const BASIS: Record<BarAxis, readonly [number, number, number]> = {
  // [u index, v index, axis index]
  z: [0, 1, 2],
  y: [2, 0, 1],
  x: [1, 2, 0],
};

/** Rounded-rectangle profile, counter-clockwise: points and outward normals in (u, v). */
function profile(hu: number, hv: number, r: number, segments: number) {
  const points: [number, number][] = [];
  const normals: [number, number][] = [];
  const corners: [number, number, number][] = [
    [hu - r, hv - r, 0],
    [-(hu - r), hv - r, Math.PI / 2],
    [-(hu - r), -(hv - r), Math.PI],
    [hu - r, -(hv - r), (3 * Math.PI) / 2],
  ];
  for (const [cu, cv, start] of corners) {
    for (let i = 0; i <= segments; i++) {
      const a = start + (i / segments) * (Math.PI / 2);
      const nu = Math.cos(a);
      const nv = Math.sin(a);
      points.push([cu + r * nu, cv + r * nv]);
      normals.push([nu, nv]);
    }
  }
  return { points, normals };
}

/**
 * A bar of `size` (x, y, z) whose four edges along `axis` are rounded with `radius` (clamped to
 * the thinner side), its two ends flat and sharp.
 */
export function bevelledBar(
  size: readonly [number, number, number],
  axis: BarAxis,
  radius: number,
  segments = 3,
): BufferGeometry {
  const [iu, iv, ia] = BASIS[axis];
  const hu = size[iu]! / 2;
  const hv = size[iv]! / 2;
  const ha = size[ia]! / 2;
  const r = Math.max(1e-5, Math.min(radius, hu * 0.9, hv * 0.9));
  const { points, normals } = profile(hu, hv, r, segments);
  const n = points.length;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const put = (
    u: number,
    v: number,
    a: number,
    nu: number,
    nv: number,
    na: number,
    s: number,
    t: number,
  ) => {
    const p = [0, 0, 0];
    const q = [0, 0, 0];
    p[iu] = u;
    p[iv] = v;
    p[ia] = a;
    q[iu] = nu;
    q[iv] = nv;
    q[ia] = na;
    pos.push(p[0]!, p[1]!, p[2]!);
    nor.push(q[0]!, q[1]!, q[2]!);
    uv.push(s, t);
  };
  // Sides: one quad per profile step, smooth normals.
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [u0, v0] = points[i]!;
    const [u1, v1] = points[j]!;
    const [nu0, nv0] = normals[i]!;
    const [nu1, nv1] = normals[j]!;
    const s0 = i / n;
    const s1 = (i + 1) / n;
    put(u0, v0, -ha, nu0, nv0, 0, s0, 0);
    put(u1, v1, -ha, nu1, nv1, 0, s1, 0);
    put(u1, v1, ha, nu1, nv1, 0, s1, 1);
    put(u0, v0, -ha, nu0, nv0, 0, s0, 0);
    put(u1, v1, ha, nu1, nv1, 0, s1, 1);
    put(u0, v0, ha, nu0, nv0, 0, s0, 1);
  }
  // Ends: flat fans (the profile is convex).
  for (const end of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b] = end > 0 ? [i, j] : [j, i];
      const [ua, va] = points[a]!;
      const [ub, vb] = points[b]!;
      put(0, 0, end * ha, 0, 0, end, 0.5, 0.5);
      put(ua, va, end * ha, 0, 0, end, 0.5 + ua / (2 * hu), 0.5 + va / (2 * hv));
      put(ub, vb, end * ha, 0, 0, end, 0.5 + ub / (2 * hu), 0.5 + vb / (2 * hv));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
