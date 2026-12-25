/**
 * Where everything in the forest stands. Pure functions with a seeded random generator, so the
 * same forest is built on every load (stable screenshots, no popping between reloads) and the
 * placement rules can be unit tested without WebGL.
 */
import { CAMERA_KEYFRAMES } from '@/story/timeline';
import { FOREST, type ForestTierConfig } from './config';

/** mulberry32: tiny, fast, deterministic PRNG returning [0, 1). */
export function createRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Centre line of the walking path at depth z. */
export function pathX(z: number): number {
  return FOREST.path.amplitude * Math.sin((z - FOREST.hero.z) * FOREST.path.frequency);
}

/** Forest floor height at (x, z): summed gentle waves, with the trodden path pressed in. */
export function groundHeight(x: number, z: number): number {
  let h = 0;
  let i = 0;
  for (const [amp, freq] of FOREST.ground.waves) {
    const phase = i * 1.7 + 0.4;
    h += amp * Math.sin(x * freq + phase) * Math.cos(z * freq * 0.83 - phase * 0.6);
    i++;
  }
  const d = Math.abs(x - pathX(z)) / FOREST.path.halfWidth;
  h -= FOREST.path.sink * Math.exp(-d * d);
  return h;
}

/** The camera's route through the forest (and on toward the grain placeholder), in xz. */
export const CORRIDOR: readonly [number, number][] = (() => {
  const pts = CAMERA_KEYFRAMES.filter((k) => k.chapter === 'forest' || k.chapter === 'grain').map(
    (k) => [k.position[0], k.position[2]] as [number, number],
  );
  const first = pts[0]!;
  // Extend behind the start pose so nothing stands right behind the camera's first view.
  return [[pathX(FOREST.trees.z[1]), FOREST.trees.z[1]], first, ...pts.slice(1)];
})();

/** Distance in xz from a point to the corridor polyline. */
export function distanceToCorridor(x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < CORRIDOR.length; i++) {
    const [ax, az] = CORRIDOR[i - 1]!;
    const [bx, bz] = CORRIDOR[i]!;
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

export interface TreePlacement {
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
  variant: number;
  /** Rotation about the vertical axis, so variants don't repeat visibly. */
  rotY: number;
  leanX: number;
  leanZ: number;
}

/** Jittered grid of trunks, kept clear of the corridor and of the hero tree. */
export function placeTrees(tier: ForestTierConfig): TreePlacement[] {
  const t = FOREST.trees;
  const rand = createRandom(FOREST.seed);
  const all: { tree: TreePlacement; score: number }[] = [];
  for (let gz = t.z[0]; gz <= t.z[1]; gz += t.spacing) {
    for (let gx = t.x[0]; gx <= t.x[1]; gx += t.spacing) {
      const x = gx + (rand() - 0.5) * t.spacing * t.jitter;
      const z = gz + (rand() - 0.5) * t.spacing * t.jitter;
      const size = rand();
      const variant = Math.floor(rand() * t.variants);
      const rotY = rand() * Math.PI * 2;
      const leanA = rand() * Math.PI * 2;
      const leanM = rand() * t.lean;
      const keep = rand();
      const corridor = distanceToCorridor(x, z);
      const radius = lerp(t.radius[0], t.radius[1], size * size);
      if (corridor < FOREST.path.clearance + radius) continue;
      if (Math.hypot(x - FOREST.hero.x, z - FOREST.hero.z) < FOREST.hero.clearRadius) continue;
      all.push({
        tree: {
          x,
          y: groundHeight(x, z),
          z,
          radius,
          height: lerp(t.height[0], t.height[1], size),
          variant,
          rotY,
          leanX: Math.cos(leanA) * leanM,
          leanZ: Math.sin(leanA) * leanM,
        },
        // Lower tiers drop far trees first; the random factor keeps the thinning irregular.
        score: corridor * (0.5 + keep),
      });
    }
  }
  all.sort((a, b) => a.score - b.score);
  return all.slice(0, Math.round(all.length * tier.treeFraction)).map((a) => a.tree);
}

export interface CardPlacement {
  x: number;
  y: number;
  z: number;
  width: number;
}

/** Far trunk cards outside the 3D tree area, where fog already hides most detail. */
export function placeCards(tier: ForestTierConfig): CardPlacement[] {
  const c = FOREST.cards;
  const t = FOREST.trees;
  const rand = createRandom(FOREST.seed + 1);
  const out: CardPlacement[] = [];
  let guard = 0;
  while (out.length < c.count && guard++ < c.count * 50) {
    const x = (rand() * 2 - 1) * c.extentX;
    const z = lerp(c.minZ, c.maxZ, rand());
    const width = lerp(c.width[0], c.width[1], rand());
    const inside = x > t.x[0] - 1 && x < t.x[1] + 1 && z > t.z[0] - 1;
    if (inside) continue;
    out.push({ x, y: groundHeight(x, z) - FOREST.trunk.sink, z, width });
  }
  return out.slice(0, Math.round(out.length * tier.cardFraction));
}

export interface ShaftPlacement {
  /** Where the shaft meets the ground. */
  x: number;
  y: number;
  z: number;
}

/** Light shafts landing beside the path, alternating sides. */
export function placeShafts(): ShaftPlacement[] {
  const s = FOREST.shafts;
  const rand = createRandom(FOREST.seed + 2);
  const out: ShaftPlacement[] = [];
  for (let i = 0; i < s.count; i++) {
    const z = lerp(s.z[0], s.z[1], (i + rand() * 0.8) / s.count);
    const side = (i % 2 === 0 ? -1 : 1) * lerp(s.side[0], s.side[1], rand());
    const x = pathX(z) + side;
    out.push({ x, y: groundHeight(x, z), z });
  }
  return out;
}

export interface MistPlacement {
  x: number;
  y: number;
  z: number;
  size: number;
  phase: number;
}

export function placeMist(count: number): MistPlacement[] {
  const m = FOREST.mist;
  const rand = createRandom(FOREST.seed + 3);
  const out: MistPlacement[] = [];
  for (let i = 0; i < count; i++) {
    const x = lerp(m.x[0], m.x[1], rand());
    const z = lerp(m.z[0], m.z[1], rand());
    // Mist settles low: bias heights toward the floor.
    const h = rand();
    const size = lerp(m.size[0], m.size[1], rand());
    // Keep the sprite's soft lower edge, not its dense centre, where it meets the floor.
    const lift = Math.max(lerp(m.y[0], m.y[1], h * h), size * m.minLift);
    out.push({ x, y: groundHeight(x, z) + lift, z, size, phase: rand() * Math.PI * 2 });
  }
  return out;
}
