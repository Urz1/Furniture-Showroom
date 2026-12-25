/**
 * The picture on a photo card: a product without a 3D model yet, shown as a framed studio
 * "photo" with its name, wood, size and price, drawn once into a canvas from products.ts.
 * The photo is a placeholder sketch of the piece's kind until real product photos arrive.
 */
import { CanvasTexture, SRGBColorSpace } from 'three';
import { formatPrice, formatSize, formatWood } from '@/content/format';
import type { Product } from '@/content/schemas';
import { SHOWROOM } from './config';

const c = SHOWROOM.card;

function cssFont(variable: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return v || fallback;
}

/** A simple silhouette of the piece's kind, standing on the studio floor line (y = base). */
function sketch(g: CanvasRenderingContext2D, p: Product, cx: number, base: number, s: number) {
  const k = p.category.toLowerCase();
  const leg = (x: number, h: number) => g.fillRect(x - s * 0.012, base - h, s * 0.024, h);
  g.beginPath();
  if (k.includes('armchair') || k.includes('sofa')) {
    g.roundRect(cx - s * 0.3, base - s * 0.34, s * 0.6, s * 0.22, s * 0.03);
    g.roundRect(cx - s * 0.3, base - s * 0.62, s * 0.12, s * 0.5, s * 0.04);
    g.roundRect(cx - s * 0.22, base - s * 0.58, s * 0.48, s * 0.28, s * 0.04);
    g.fill();
    leg(cx - s * 0.26, s * 0.12);
    leg(cx + s * 0.26, s * 0.12);
  } else if (k.includes('chair')) {
    g.roundRect(cx - s * 0.18, base - s * 0.36, s * 0.36, s * 0.05, s * 0.01);
    g.roundRect(cx - s * 0.18, base - s * 0.74, s * 0.05, s * 0.42, s * 0.01);
    g.roundRect(cx - s * 0.16, base - s * 0.72, s * 0.28, s * 0.16, s * 0.03);
    g.fill();
    leg(cx - s * 0.15, s * 0.32);
    leg(cx + s * 0.15, s * 0.32);
  } else if (k.includes('table') || k.includes('desk') || k.includes('bench')) {
    const round = p.dimensionsCm.width === p.dimensionsCm.depth;
    if (round) g.ellipse(cx, base - s * 0.5, s * 0.36, s * 0.06, 0, 0, Math.PI * 2);
    else g.roundRect(cx - s * 0.38, base - s * 0.52, s * 0.76, s * 0.05, s * 0.01);
    g.fill();
    if (round) g.fillRect(cx - s * 0.025, base - s * 0.48, s * 0.05, s * 0.48);
    else {
      leg(cx - s * 0.32, s * 0.48);
      leg(cx + s * 0.32, s * 0.48);
    }
    if (round) g.fillRect(cx - s * 0.16, base - s * 0.03, s * 0.32, s * 0.03);
  } else {
    g.roundRect(cx - s * 0.26, base - s * 0.7, s * 0.52, s * 0.64, s * 0.01);
    g.fill();
    leg(cx - s * 0.22, s * 0.08);
    leg(cx + s * 0.22, s * 0.08);
  }
}

/** Draws the card for a product. `scale` shrinks the canvas (low tier). */
export function photoCardTexture(p: Product, scale = 1): CanvasTexture {
  const [w, h] = c.size;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * c.pixelsPerMetre * scale);
  canvas.height = Math.round(h * c.pixelsPerMetre * scale);
  const g = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const serif = cssFont('--font-serif', 'Georgia, serif');
  const sans = cssFont('--font-sans', 'system-ui, sans-serif');
  // Paper mount, then the photo: a studio wall over a floor, the piece on it.
  g.fillStyle = c.paper;
  g.fillRect(0, 0, W, H);
  const m = W * 0.07;
  const photoH = H * 0.64;
  const wall = g.createLinearGradient(0, m, 0, m + photoH);
  wall.addColorStop(0, c.backdrop[0]);
  wall.addColorStop(1, c.backdrop[1]);
  g.fillStyle = wall;
  g.fillRect(m, m, W - 2 * m, photoH);
  const floorY = m + photoH * 0.82;
  g.fillStyle = 'rgba(60, 44, 30, 0.08)';
  g.fillRect(m, floorY, W - 2 * m, m + photoH - floorY);
  g.fillStyle = 'rgba(70, 48, 30, 0.18)';
  g.beginPath();
  g.ellipse(W / 2, floorY + photoH * 0.02, W * 0.3, photoH * 0.025, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#8a6544';
  sketch(g, p, W / 2, floorY + photoH * 0.02, photoH * 0.85);
  // Caption.
  let y = m + photoH + H * 0.075;
  g.fillStyle = c.ink;
  g.textBaseline = 'alphabetic';
  g.font = `500 ${Math.round(H * 0.052)}px ${serif}`;
  g.fillText(p.name, m, y, W - 2 * m);
  g.fillStyle = c.muted;
  g.font = `400 ${Math.round(H * 0.03)}px ${sans}`;
  y += H * 0.055;
  g.fillText(formatWood(p), m, y, W - 2 * m);
  y += H * 0.042;
  g.fillText(formatSize(p), m, y, W - 2 * m);
  g.fillStyle = c.ink;
  g.font = `500 ${Math.round(H * 0.034)}px ${sans}`;
  y += H * 0.06;
  g.fillText(formatPrice(p.priceEtb), m, y, W - 2 * m);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
