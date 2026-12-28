/**
 * Real wood scans layered into the grain shader (Realism.md: scanned wood carries the surface;
 * the procedural grain stays as the mask and the fine detail).
 *
 * - End grain (a real log end, TreeEnd002) shows on faces that cut across the log axis.
 * - Flat-sawn long grain (teak veneer) shows on faces along the axis.
 * - In between (the slice turning from rings to plank), the procedural grain shows, and each
 *   switch runs ring by ring, ordered by the procedural rings.
 *
 * Textures are built by `npm run assets` (scripts/lib/woodScans.ts) into public/textures/grain/.
 * Licences: assets-src/LICENSES.md.
 */
import {
  Color,
  DataTexture,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
  type Texture,
} from 'three';
import { BitmapTextureLoader } from '@/three/loaders/BitmapTextureLoader';
import { uploadFirst } from '@/three/loaders/uploadQueue';
import type { Tier } from '@/three/quality/tiers';
import type { WoodGrainParams } from './config';
import manifest from './scan-manifest.json';

/** How the scans sit in the log and blend; every value here is tuned by eye on the dive. */
export const SCAN = {
  /** Texture edge (px) per tier: files are public/textures/grain/<id>-<colour|data>-<size>.avif. */
  size: { low: 1024, medium: 2048, high: 2048 } satisfies Record<Tier, number>,
  /** Anisotropic filtering per tier (grazing views of the plank). */
  anisotropy: { low: 2, medium: 4, high: 8 } satisfies Record<Tier, number>,
  end: {
    /**
     * Radius (m) at which the scan's shortest pith-to-bark distance lands: a little beyond the
     * hero cut's widest rim (unit-tested), so the cut never shows the scan's background.
     */
    cover: 0.56,
    /** Face normal |axis component| over which end grain fades in (fully across the axis = 1). */
    facing: [0.82, 0.97] as const,
  },
  flat: {
    /** Metres covered by one repeat of the teak scan (Poly Haven: 1 m wide). */
    metresPerRepeat: 1,
    /** Face normal |axis component| under which long grain fades in (along the axis = 0). */
    facing: [0.12, 0.42] as const,
  },
  /** How much of the species tint is applied (1 = scan mean colour becomes the species colour). */
  tint: 1,
  /** Scan normal-map strength. */
  normalScale: 1,
  /** Softness of the ring-ordered switch between layers (mask units). */
  soft: 0.12,
  /** Share of the procedural relief kept under a scan (fine pores and fibre stay). */
  reliefKept: 0.45,
  /** Share of the procedural pores kept under a scan (the scan has its own at normal distance). */
  poresKept: 0.5,
  /**
   * Screen pixels per scan texel over which the scan's own relief fades out (macro): from x it
   * starts handing the relief back to the procedural detail, by y it has.
   */
  magnify: [1.5, 4] as const,
  /** Range the scan's tone may scale the procedural colour by, once magnified. */
  toneRange: [0.7, 1.3] as const,
  /**
   * Seconds the scans stay loaded after their last user lets go. A jump in the story (the skip
   * link, a chapter on the progress line) unmounts the forest's log in the same commit that mounts
   * the workshop plank: without the wait the scans were disposed and loaded all over again.
   */
  releaseDelaySeconds: 3,
} as const;

export interface ScanUniforms {
  [name: string]: IUniform;
  uScanMix: IUniform<number>;
  uScanEndColour: IUniform<Texture>;
  uScanEndData: IUniform<Texture>;
  uScanEndTint: IUniform<Color>;
  uScanEndPith: IUniform<Vector2>;
  uScanEndMetres: IUniform<number>;
  uScanEndRadius: IUniform<number>;
  uScanEndFacing: IUniform<Vector2>;
  uScanFlatColour: IUniform<Texture>;
  uScanFlatData: IUniform<Texture>;
  uScanFlatTint: IUniform<Color>;
  uScanFlatMetres: IUniform<number>;
  uScanFlatFacing: IUniform<Vector2>;
  uScanSoft: IUniform<number>;
  uScanNormalScale: IUniform<number>;
  uScanReliefKept: IUniform<number>;
  uScanPoresKept: IUniform<number>;
  uScanTexSize: IUniform<number>;
  uScanMagnify: IUniform<Vector2>;
  uScanLum: IUniform<number>;
  uScanToneRange: IUniform<Vector2>;
  /**
   * A real photo laid on the top face (y = 0) in object space, over everything else: the hero
   * plank carries the dive's flat-board photo where the hand-over happens (src/scenes/forest/
   * plates). Rows map object (x, z) to the photo's uv (v down). Mix 0 = off.
   */
  uScanDecal: IUniform<Texture>;
  uScanDecalMix: IUniform<number>;
  uScanDecalMap0: IUniform<Vector4>;
  uScanDecalMap1: IUniform<Vector4>;
  uScanDecalTint: IUniform<Vector3>;
  /** The decal photo's mean luminance (linear): the hand-over wipe orders itself by its fibres. */
  uScanDecalLum: IUniform<number>;
  /**
   * Real photos of one board, dry and oiled, laid over a table top's face (y = 0, addressed by the
   * top's uv, which spans the whole top): the oil amount blends dry -> oiled, so the oiled look
   * is a photograph, not a shader effect (src/scenes/workshop/OilPair.tsx). Mix 0 = off.
   */
  uTopDry: IUniform<Texture>;
  uTopOiled: IUniform<Texture>;
  uTopPairMix: IUniform<number>;
  /** Top face size (m): across (u) and along (v) the boards. */
  uTopSize: IUniform<Vector2>;
  /** Metres one photo covers across and along the grain (mirror-repeated beyond). */
  uTopPhotoMetres: IUniform<Vector2>;
}

/** 1x1 stand-ins until the scans load (uScanMix stays 0, so they are never seen). */
function pixel(r: number, g: number, b: number): DataTexture {
  const t = new DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, RGBAFormat);
  t.needsUpdate = true;
  return t;
}
let standIns: { colour: DataTexture; data: DataTexture } | null = null;
function standIn() {
  standIns ??= { colour: pixel(128, 128, 128), data: pixel(128, 128, 180) };
  return standIns;
}

const end = manifest.end as { mean: number[]; pith: number[]; minEdge: number };
const flat = manifest.flat as { mean: number[] };

/**
 * Tint that turns a scan's mean colour into the species' mean colour (linear, per channel), so
 * scan and procedural grain share one tone and the blend never flashes.
 */
export function scanTint(params: WoodGrainParams, mean: readonly number[], out: Color): Color {
  const target = speciesMean(params, new Color());
  const k = SCAN.tint;
  out.setRGB(
    1 + k * (target.r / Math.max(mean[0]!, 1e-4) - 1),
    1 + k * (target.g / Math.max(mean[1]!, 1e-4) - 1),
    1 + k * (target.b / Math.max(mean[2]!, 1e-4) - 1),
  );
  return out;
}

/** The species' mean colour (linear): earlywood and latewood mixed as wg_latewood averages them. */
export function speciesMean(params: WoodGrainParams, out: Color): Color {
  const late = new Color(params.latewood);
  const lw = Math.min(
    0.5 * params.latewoodWidth * (1 + params.edgeSoftness) * params.ringContrast,
    1,
  );
  return out.set(params.earlywood).lerp(late, lw);
}

/** Relative luminance of a linear colour. */
const luminance = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** Metres per texture unit for the end-grain scan, from SCAN.end.cover. */
export const END_METRES = SCAN.end.cover / end.minEdge;

/** Scan uniforms for one virtual log of the given species (textures load later, see acquire). */
export function createScanUniforms(params: WoodGrainParams): ScanUniforms {
  const s = standIn();
  return {
    uScanMix: { value: 0 },
    uScanEndColour: { value: s.colour },
    uScanEndData: { value: s.data },
    uScanEndTint: { value: scanTint(params, end.mean, new Color()) },
    uScanEndPith: { value: new Vector2(end.pith[0], end.pith[1]) },
    uScanEndMetres: { value: END_METRES },
    uScanEndRadius: { value: SCAN.end.cover },
    uScanEndFacing: { value: new Vector2(...SCAN.end.facing) },
    uScanFlatColour: { value: s.colour },
    uScanFlatData: { value: s.data },
    uScanFlatTint: { value: scanTint(params, flat.mean, new Color()) },
    uScanFlatMetres: { value: SCAN.flat.metresPerRepeat },
    uScanFlatFacing: { value: new Vector2(...SCAN.flat.facing) },
    uScanSoft: { value: SCAN.soft },
    uScanNormalScale: { value: SCAN.normalScale },
    uScanReliefKept: { value: SCAN.reliefKept },
    uScanPoresKept: { value: SCAN.poresKept },
    uScanTexSize: { value: SCAN.size.high },
    uScanMagnify: { value: new Vector2(...SCAN.magnify) },
    uScanLum: { value: luminance(speciesMean(params, new Color())) },
    uScanToneRange: { value: new Vector2(...SCAN.toneRange) },
    uScanDecal: { value: s.colour },
    uScanDecalMix: { value: 0 },
    uScanDecalMap0: { value: new Vector4() },
    uScanDecalMap1: { value: new Vector4() },
    uScanDecalTint: { value: new Vector3(1, 1, 1) },
    uScanDecalLum: { value: 1 },
    uTopDry: { value: s.colour },
    uTopOiled: { value: s.colour },
    uTopPairMix: { value: 0 },
    uTopSize: { value: new Vector2(1, 1) },
    uTopPhotoMetres: { value: new Vector2(1, 1) },
  };
}

/** Puts a photo on the top face (see ScanUniforms.uScanDecal), or takes it off (null). */
export function setScanDecal(u: ScanUniforms, texture: Texture | null, meanLum = 1): void {
  u.uScanDecal.value = texture ?? standIn().colour;
  u.uScanDecalLum.value = meanLum;
  if (!texture) u.uScanDecalMix.value = 0;
}

export const hasScans = (u: Record<string, IUniform>): boolean => 'uScanMix' in u;

const url = (id: 'end' | 'flat', kind: 'colour' | 'data', size: number) =>
  `/textures/grain/${id}-${kind}-${size}.avif`;

interface Loaded {
  tier: Tier;
  textures: Texture[];
  /** Uniform sets using the scans, with how many components hold each (several share one). */
  users: Map<ScanUniforms, number>;
  ready: boolean;
  /** Pending release once the last user let go (SCAN.releaseDelaySeconds). */
  releaseTimer: ReturnType<typeof setTimeout> | null;
}
let loaded: Loaded | null = null;

function prepare(t: Texture, colour: boolean, tier: Tier): Texture {
  t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = SCAN.anisotropy[tier];
  t.needsUpdate = true;
  return t;
}

function apply(u: ScanUniforms, l: Loaded): void {
  const [ec, ed, fc, fd] = l.textures as [Texture, Texture, Texture, Texture];
  u.uScanEndColour.value = ec;
  u.uScanEndData.value = ed;
  u.uScanFlatColour.value = fc;
  u.uScanFlatData.value = fd;
  u.uScanTexSize.value = SCAN.size[l.tier];
  u.uScanMix.value = 1;
}

function reset(u: ScanUniforms): void {
  const s = standIn();
  u.uScanMix.value = 0;
  u.uScanEndColour.value = s.colour;
  u.uScanEndData.value = s.data;
  u.uScanFlatColour.value = s.colour;
  u.uScanFlatData.value = s.data;
}

function release(l: Loaded): void {
  if (l.releaseTimer) clearTimeout(l.releaseTimer);
  l.releaseTimer = null;
  for (const u of l.users.keys()) reset(u);
  l.users.clear();
  for (const t of l.textures) t.dispose();
  if (loaded === l) loaded = null;
}

/**
 * Starts (or joins) loading the scans for a tier and points `u` at them once ready. Returns the
 * release function: the textures are disposed when the last user releases them, or when the
 * tier changes.
 */
export function acquireScans(u: ScanUniforms, tier: Tier): () => void {
  if (loaded && loaded.tier !== tier) release(loaded);
  if (!loaded) {
    const l: Loaded = { tier, textures: [], users: new Map(), ready: false, releaseTimer: null };
    loaded = l;
    const size = SCAN.size[tier];
    const loader = new BitmapTextureLoader();
    const files: [string, boolean][] = [
      [url('end', 'colour', size), true],
      [url('end', 'data', size), false],
      [url('flat', 'colour', size), true],
      [url('flat', 'data', size), false],
    ];
    Promise.all(files.map(([f]) => loader.loadAsync(f)))
      .then(async (textures) => {
        textures.forEach((t, i) => prepare(t, files[i]![1], tier));
        // Bound only once on the GPU: the grain materials may already be drawing. Ahead of the
        // rest of the queue: the hero wood is on screen in every chapter that holds the scans.
        if (loaded === l) await uploadFirst(...textures);
        if (loaded !== l) {
          for (const t of textures) t.dispose();
          return;
        }
        l.textures = textures;
        l.ready = true;
        for (const user of l.users.keys()) apply(user, l);
      })
      .catch((error: unknown) => {
        // The procedural grain carries on alone; say so once, in the debug console only.
        if (process.env.NODE_ENV !== 'production') console.info('Wood scans unavailable', error);
      });
  }
  const l = loaded;
  if (l.releaseTimer) clearTimeout(l.releaseTimer);
  l.releaseTimer = null;
  l.users.set(u, (l.users.get(u) ?? 0) + 1);
  if (l.ready) apply(u, l);
  return () => {
    const n = (l.users.get(u) ?? 1) - 1;
    if (n > 0) {
      l.users.set(u, n);
      return;
    }
    l.users.delete(u);
    reset(u);
    if (l.users.size > 0 || l.releaseTimer) return;
    l.releaseTimer = setTimeout(() => {
      l.releaseTimer = null;
      if (l.users.size === 0) release(l);
    }, SCAN.releaseDelaySeconds * 1000);
  };
}
