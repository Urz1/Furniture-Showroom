/**
 * Procedural placeholder models for the showroom's products, each built from the product's size
 * (products.ts) and its model spec (SHOWROOM.models): plain boxes merged into one geometry per
 * material, so a piece costs one or two draw calls. Every piece stands with its centre on the
 * floor at the origin, facing +z. Real models from Blender replace these later (see README).
 */
import { BoxGeometry, type BufferGeometry, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHOWROOM, type PieceModel } from './config';

type Size = readonly [number, number, number];

/** A box of size (sx, sy, sz) centred at (x, y, z). */
export function box(sx: number, sy: number, sz: number, x: number, y: number, z: number) {
  const g = new BoxGeometry(sx, sy, sz);
  g.translate(x, y, z);
  return g;
}

export function merge(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** Geometry per material: wood (the woodGrain material), and optionally seams (dark strips),
 *  fabric and linen (upholstery and bedding). */
export interface PieceGeometry {
  wood: BufferGeometry;
  seams?: BufferGeometry;
  fabric?: BufferGeometry;
  linen?: BufferGeometry;
  accent?: BufferGeometry;
}

/** A dining chair (seat centre on the floor at the origin, facing +z): seat, legs, back posts and
 *  rails. */
export function chairGeometry([W, D, H]: Size): BufferGeometry {
  const c = SHOWROOM.chairs;
  const L = c.leg;
  const seatTop = c.seatHeight;
  const x = W / 2 - L / 2;
  const front = D / 2 - L / 2;
  const back = -front;
  const parts = [
    box(W, c.seatThickness, D - L, 0, seatTop - c.seatThickness / 2, L / 2),
    box(L, seatTop - c.seatThickness, L, -x, (seatTop - c.seatThickness) / 2, front),
    box(L, seatTop - c.seatThickness, L, x, (seatTop - c.seatThickness) / 2, front),
    box(L, H, L, -x, H / 2, back),
    box(L, H, L, x, H / 2, back),
  ];
  const r = c.rails;
  const railTop = H - r.top / 2;
  const railLow = seatTop + (H - seatTop) * 0.35;
  for (let i = 0; i < r.count; i++) {
    const top = i === r.count - 1;
    const y = railLow + ((railTop - railLow) * i) / (r.count - 1);
    parts.push(box(W - 2 * L, top ? r.top : r.height, r.thickness, 0, y, back));
  }
  return merge(parts);
}

/** Case furniture: a body on short legs with door or drawer seams, or open shelving (sides,
 *  top, bottom, back and shelves). */
function caseGeometry([W, D, H]: Size, m: Extract<PieceModel, { kind: 'case' }>): PieceGeometry {
  const cw = SHOWROOM.casework;
  const L = cw.leg;
  const legH = m.legHeight;
  const bodyH = H - legH;
  const lx = W / 2 - L * 1.5;
  const lz = D / 2 - L * 1.5;
  const legs = [
    box(L, legH, L, -lx, legH / 2, -lz),
    box(L, legH, L, lx, legH / 2, -lz),
    box(L, legH, L, -lx, legH / 2, lz),
    box(L, legH, L, lx, legH / 2, lz),
  ];
  const yMid = legH + bodyH / 2;
  if (m.shelves > 0) {
    const t = cw.board;
    const parts = [
      ...legs,
      box(t, bodyH, D, -W / 2 + t / 2, yMid, 0),
      box(t, bodyH, D, W / 2 - t / 2, yMid, 0),
      box(W, t, D, 0, legH + t / 2, 0),
      box(W, t, D, 0, H - t / 2, 0),
      box(W - 2 * t, bodyH - 2 * t, t * 0.5, 0, yMid, -D / 2 + t * 0.25),
    ];
    for (let i = 1; i <= m.shelves - 1; i++)
      parts.push(box(W - 2 * t, t, D - t, 0, legH + (bodyH * i) / m.shelves, t / 2));
    return { wood: merge(parts) };
  }
  const wood = merge([...legs, box(W, bodyH, D, 0, yMid, 0)]);
  const seams: BufferGeometry[] = [];
  const s = cw.seam;
  const zf = D / 2 + 0.001;
  for (let i = 1; i < m.doors; i++) {
    const x = -W / 2 + (W * i) / m.doors;
    seams.push(box(s, bodyH - 0.04, 0.002, x, yMid, zf));
  }
  for (let i = 1; i < m.drawers; i++) {
    const y = legH + (bodyH * i) / m.drawers;
    seams.push(box(W - 0.04, s, 0.002, 0, y, zf));
  }
  // Small pulls: one per door near the meeting edge, one per drawer in the middle.
  const pull = (x: number, y: number) => box(0.012, 0.06, 0.018, x, y, zf + 0.009);
  for (let i = 0; i < m.doors; i++) {
    const x = -W / 2 + (W * (i + 0.5)) / m.doors;
    const toward = i < m.doors / 2 ? 1 : -1;
    seams.push(pull(x + toward * ((W / m.doors) * 0.38), yMid));
  }
  for (let i = 0; i < m.drawers; i++)
    seams.push(box(0.12, 0.012, 0.018, 0, legH + (bodyH * (i + 0.5)) / m.drawers, zf + 0.009));
  return { wood, seams: seams.length ? merge(seams) : undefined };
}

/** Tables, benches and desks: a top on four legs, with aprons under the top. */
function tableGeometry([W, D, H]: Size, m: Extract<PieceModel, { kind: 'table' }>): PieceGeometry {
  const L = m.leg;
  const lx = W / 2 - m.inset - L / 2;
  const lz = D / 2 - Math.min(m.inset, D * 0.2) - L / 2;
  const legH = H - m.top;
  const parts = [
    box(W, m.top, D, 0, H - m.top / 2, 0),
    box(L, legH, L, -lx, legH / 2, -lz),
    box(L, legH, L, lx, legH / 2, -lz),
    box(L, legH, L, -lx, legH / 2, lz),
    box(L, legH, L, lx, legH / 2, lz),
  ];
  if (m.apron > 0) {
    const y = H - m.top - m.apron / 2;
    const t = L * 0.45;
    parts.push(box(2 * lx, m.apron, t, 0, y, -lz));
    parts.push(box(2 * lx, m.apron, t, 0, y, lz));
    parts.push(box(t, m.apron, 2 * lz, -lx, y, 0));
    parts.push(box(t, m.apron, 2 * lz, lx, y, 0));
  }
  return { wood: merge(parts) };
}

/** A sofa: a wooden plinth on short legs, seat and back cushions, two arms. */
function sofaGeometry([W, D, H]: Size, m: Extract<PieceModel, { kind: 'sofa' }>): PieceGeometry {
  const s = SHOWROOM.sofa;
  const arm = s.arm;
  const legH = s.base * 0.6;
  const plinth = s.base - legH;
  const L = 0.04;
  const wood = merge([
    box(W, plinth, D, 0, legH + plinth / 2, 0),
    box(L, legH, L, -W / 2 + 0.08, legH / 2, -D / 2 + 0.08),
    box(L, legH, L, W / 2 - 0.08, legH / 2, -D / 2 + 0.08),
    box(L, legH, L, -W / 2 + 0.08, legH / 2, D / 2 - 0.08),
    box(L, legH, L, W / 2 - 0.08, legH / 2, D / 2 - 0.08),
  ]);
  const seatW = (W - 2 * arm - (m.seats - 1) * s.cushionGap) / m.seats;
  const seatD = D - s.back;
  const seatTh = s.seatHeight - s.base;
  const fabric: BufferGeometry[] = [
    box(arm, H * 0.78 - s.base, D, -W / 2 + arm / 2, s.base + (H * 0.78 - s.base) / 2, 0),
    box(arm, H * 0.78 - s.base, D, W / 2 - arm / 2, s.base + (H * 0.78 - s.base) / 2, 0),
    box(W - 2 * arm, H - s.base, s.back * 0.6, 0, s.base + (H - s.base) / 2, -D / 2 + s.back * 0.3),
  ];
  for (let i = 0; i < m.seats; i++) {
    const x = -W / 2 + arm + seatW / 2 + i * (seatW + s.cushionGap);
    fabric.push(box(seatW, seatTh, seatD, x, s.base + seatTh / 2, D / 2 - seatD / 2));
    fabric.push(
      box(
        seatW,
        (H - s.seatHeight) * 0.85,
        s.back * 0.55,
        x,
        s.seatHeight + (H - s.seatHeight) * 0.42,
        -D / 2 + s.back * 0.85,
      ),
    );
  }
  return { wood, fabric: merge(fabric) };
}

/** A bed: a wooden frame and headboard on legs, mattress and duvet, pillows and a folded throw. */
function bedGeometry([W, D, H]: Size): PieceGeometry {
  const b = SHOWROOM.bed;
  const t = b.headboard;
  const rail = b.rail;
  const frameTop = b.frame;
  const wood = merge([
    box(W, H, t, 0, H / 2, -D / 2 + t / 2),
    box(W, frameTop * 0.55, rail, 0, frameTop * 0.72, D / 2 - rail / 2),
    box(rail, frameTop * 0.55, D - t, -W / 2 + rail / 2, frameTop * 0.72, t / 2),
    box(rail, frameTop * 0.55, D - t, W / 2 - rail / 2, frameTop * 0.72, t / 2),
    box(0.05, frameTop * 0.45, 0.05, -W / 2 + 0.05, frameTop * 0.225, D / 2 - 0.05),
    box(0.05, frameTop * 0.45, 0.05, W / 2 - 0.05, frameTop * 0.225, D / 2 - 0.05),
  ]);
  const inW = W - 2 * rail - 0.02;
  const inD = D - t - rail - 0.02;
  const zc = (t - rail) / 2;
  const mTop = frameTop + b.mattress;
  const [pw, ph, pd] = b.pillow;
  const pz = -D / 2 + t + pd / 2 + 0.04;
  const linen = merge([
    box(inW, b.mattress, inD, 0, frameTop + b.mattress / 2, zc),
    // Duvet over the lower three quarters, a little proud of the mattress.
    box(inW + 0.04, 0.05, inD * 0.72, 0, mTop + 0.02, zc + inD * 0.14),
    box(pw, ph, pd, -inW / 4, mTop + ph / 2, pz),
    box(pw, ph, pd, inW / 4, mTop + ph / 2, pz),
  ]);
  const accent = box(inW + 0.06, 0.03, 0.42, 0, mTop + 0.06, D / 2 - rail - 0.32);
  return { wood, linen, accent };
}

/** The geometries for a product's model. Hero and dining chairs are built elsewhere. */
export function pieceGeometry(model: PieceModel, size: Size): PieceGeometry | null {
  switch (model.kind) {
    case 'case':
      return caseGeometry(size, model);
    case 'table':
      return tableGeometry(size, model);
    case 'sofa':
      return sofaGeometry(size, model);
    case 'bed':
      return bedGeometry(size);
    default:
      return null;
  }
}

/** A framed photo card on an easel (centre on the floor at the origin, facing +z): frame, the
 *  picture plane (uv 0..1) and three thin legs. */
export function cardGeometry(): { frame: BufferGeometry; picture: BufferGeometry } {
  const c = SHOWROOM.card;
  const [pw, ph] = c.size;
  const f = c.frame;
  const fw = pw + 2 * f;
  const fh = ph + 2 * f;
  const legLen = c.y + fh / 2 + 0.05;
  const frame = merge([
    box(fw, f, c.depth, 0, c.y + ph / 2 + f / 2, 0),
    box(fw, f, c.depth, 0, c.y - ph / 2 - f / 2, 0),
    box(f, ph, c.depth, -pw / 2 - f / 2, c.y, 0),
    box(f, ph, c.depth, pw / 2 + f / 2, c.y, 0),
    // Backing board behind the picture.
    box(pw, ph, 0.006, 0, c.y, -c.depth / 2 + 0.003),
    // Easel: two front legs either side, a back leg; a ledge under the frame.
    tilted(c.leg, legLen, -fw * 0.32, legLen / 2, 0.03, 0.06),
    tilted(c.leg, legLen, fw * 0.32, legLen / 2, 0.03, 0.06),
    tilted(c.leg, legLen, 0, legLen / 2 - 0.02, -c.splay / 2, -c.splay / legLen),
    box(fw * 0.8, 0.02, 0.06, 0, c.y - fh / 2 - 0.01, 0.025),
  ]);
  const picture = new PlaneGeometry(pw, ph);
  picture.translate(0, c.y, c.depth / 2 - 0.004);
  return { frame, picture };
}

/** A leg of section s and length len, centred at (x, y, z), leaning by `lean` radians about x. */
function tilted(s: number, len: number, x: number, y: number, z: number, lean: number) {
  const g = new BoxGeometry(s, len, s);
  g.rotateX(lean);
  g.translate(x, y, z);
  return g;
}
