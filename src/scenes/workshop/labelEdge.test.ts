import { describe, expect, it } from 'vitest';
import { edgeShift } from './labelEdge';

describe('diagram label edge shift', () => {
  it('leaves a label that fits where it is', () => {
    expect(edgeShift(180, 100, 360, 12)).toBe(0);
  });
  it('slides a label in from either edge, just enough', () => {
    expect(edgeShift(40, 120, 360, 12)).toBe(32);
    expect(edgeShift(340, 120, 360, 12)).toBe(-52);
  });
  it('centres a label wider than the room', () => {
    expect(edgeShift(30, 400, 360, 12)).toBe(150);
  });
});
