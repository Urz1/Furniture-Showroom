import { describe, expect, it } from 'vitest';
import { WORKSHOP } from './config';
import {
  CUT_Z,
  FLOOR_Y,
  LONG_PIECE_Z,
  PLANK_REST_TOP_Y,
  PLANK_Z0,
  TABLE_SIZE,
  TABLE_TOP_Y,
} from './layout';
import {
  createPose,
  seat,
  HERO_BOARD,
  partPose,
  SEAT_T,
  TABLE_PARTS,
  TOP_DEPTH,
  type Pose,
  type TablePart,
} from './table';

/** Conservative world AABB of a part's box at a pose (rotations are small, so it is tight). */
function aabb(part: TablePart, pose: Pose) {
  const [sx, sy, sz] = part.size;
  // Boards are posed by their top face; their box hangs below it.
  const cy = part.kind === 'board' ? pose.p[1] - sy / 2 : pose.p[1];
  const corners: number[][] = [];
  const [rx, ry, rz] = pose.r;
  for (const x of [-sx / 2, sx / 2])
    for (const y of [-sy / 2, sy / 2])
      for (const z of [-sz / 2, sz / 2]) {
        // R = Rx Ry Rz applied to (x, y, z) (three's XYZ Euler order).
        let [a, b, c] = [x, y, z];
        [a, b] = [a * Math.cos(rz) - b * Math.sin(rz), a * Math.sin(rz) + b * Math.cos(rz)];
        [a, c] = [a * Math.cos(ry) + c * Math.sin(ry), -a * Math.sin(ry) + c * Math.cos(ry)];
        [b, c] = [b * Math.cos(rx) - c * Math.sin(rx), b * Math.sin(rx) + c * Math.cos(rx)];
        corners.push([pose.p[0] + a, cy + b, pose.p[2] + c]);
      }
  const min = [0, 1, 2].map((i) => Math.min(...corners.map((c) => c[i]!)));
  const max = [0, 1, 2].map((i) => Math.max(...corners.map((c) => c[i]!)));
  return { min, max };
}

const overlaps = (a: ReturnType<typeof aabb>, b: ReturnType<typeof aabb>, gap = 0) =>
  [0, 1, 2].every((i) => a.min[i]! < b.max[i]! + gap && b.min[i]! < a.max[i]! + gap);

describe('hero table', () => {
  it('is sized from the hero product', () => {
    expect(TABLE_SIZE.length).toBeCloseTo(2.0, 6);
    expect(TOP_DEPTH).toBeCloseTo(TABLE_SIZE.depth, 1); // three plank widths, within 1 cm
    expect(TABLE_TOP_Y - FLOOR_Y).toBeCloseTo(TABLE_SIZE.height, 9);
  });

  it('the cut trims the plank to the table length, and the long piece is the middle board', () => {
    expect(CUT_Z - PLANK_Z0).toBeCloseTo(TABLE_SIZE.length, 9);
    expect(HERO_BOARD.arrive.p).toEqual([0, PLANK_REST_TOP_Y, LONG_PIECE_Z]);
    expect(HERO_BOARD.assembled.p[2]).toBeCloseTo(LONG_PIECE_Z, 9);
    expect(HERO_BOARD.size[2]).toBeCloseTo(TABLE_SIZE.length, 9);
  });

  it('has 3 top boards, 4 aprons and 4 legs with unique ids', () => {
    const count = (k: string) => TABLE_PARTS.filter((p) => p.kind.startsWith(k)).length;
    expect(count('board')).toBe(3);
    expect(count('apron')).toBe(4);
    expect(count('leg')).toBe(4);
    expect(new Set(TABLE_PARTS.map((p) => p.id)).size).toBe(TABLE_PARTS.length);
  });

  it('legs stand on the floor; the top sits on the legs', () => {
    for (const p of TABLE_PARTS.filter((p) => p.kind === 'leg')) {
      expect(p.assembled.p[1] - p.size[1] / 2).toBeCloseTo(FLOOR_Y, 9);
      expect(p.assembled.p[1] + p.size[1] / 2).toBeCloseTo(TABLE_TOP_Y - WORKSHOP.plank.size[1], 9);
    }
  });

  it('exploded layout: no two parts overlap (with 2 cm clearance)', () => {
    const boxes = TABLE_PARTS.map((p) => ({ id: p.id, box: aabb(p, p.exploded) }));
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++)
        expect(
          overlaps(boxes[i]!.box, boxes[j]!.box, 0.02),
          `${boxes[i]!.id} overlaps ${boxes[j]!.id}`,
        ).toBe(false);
  });

  it('poses hit arrive, exploded and assembled exactly at the beat ends', () => {
    const out = createPose();
    for (const part of TABLE_PARTS) {
      expect(partPose(part, 0, 0, out).p).toEqual(part.arrive.p);
      const e = partPose(part, 1, 0, out);
      e.p.forEach((v, i) => expect(v).toBeCloseTo(part.exploded.p[i]!, 9));
      const s = partPose(part, 1, 1, out);
      s.p.forEach((v, i) => expect(v).toBeCloseTo(part.assembled.p[i]!, 9));
    }
  });

  it('motion is continuous through explode and assembly (no jumps)', () => {
    const out = createPose();
    const prev = createPose();
    for (const part of TABLE_PARTS) {
      partPose(part, 0, 0, prev);
      const steps = 400;
      for (let i = 1; i <= 2 * steps; i++) {
        const explode = Math.min(i / steps, 1);
        const lock = Math.max(i / steps - 1, 0);
        partPose(part, explode, lock, out);
        const d = Math.hypot(...out.p.map((v, k) => v - prev.p[k]!));
        expect(d, `${part.id} jumps at step ${i}`).toBeLessThan(0.08);
        prev.p = [...out.p];
      }
    }
  });

  it('joints close with a firm stop: never past home, no rebound', () => {
    let prev = 0;
    for (let t = 0; t <= 1; t += 0.001) {
      const k = seat(t);
      expect(k).toBeLessThanOrEqual(1);
      expect(k).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = k;
    }
    expect(seat(SEAT_T)).toBe(1);
    expect(seat(1)).toBe(1);
    expect(SEAT_T).toBeGreaterThan(0.4);
    expect(SEAT_T).toBeLessThan(1);
    // The stop is firm: the last step into the joint is quick, not a slow creep.
    const g = WORKSHOP.table.seat;
    const pushSpeed = (1 - g.near) / g.push;
    expect(seat(SEAT_T) - seat(SEAT_T - 0.01)).toBeCloseTo(pushSpeed * 0.01, 6);
  });

  it('assembles in the order legs, aprons, top', () => {
    const a = WORKSHOP.table.assemble;
    expect(a.legs[0]).toBeLessThan(a.aprons[0]);
    expect(a.aprons[0]).toBeLessThan(a.top[0]);
    expect(a.top[1]).toBe(1);
  });
});
