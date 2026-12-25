/**
 * The shared realism passes, all display-referred (they read display targets, see
 * src/three/post/displayTarget.ts, so meshes have been through AgX in-material and footage /
 * splats are already camera-encoded):
 *
 *   physical DoF  ->  camera motion blur  ->  grade (LUT, grain, vignette, dither)  ->  screen
 *
 * Up to MAX_VIEWS views share a frame (the realism lab shows three side by side); every per-view
 * value is a uniform array indexed by the view under the pixel. Pixels at depth 1 (nothing drawn,
 * or a footage backplate, which carries its own lens and shutter) are left sharp and unblurred.
 */
import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  ShaderMaterial,
  Vector2,
  Vector4,
  type Data3DTexture,
  type Texture,
} from 'three';
import { cocGlsl } from '../camera/lens';
import { GRADE } from '../config';

export const MAX_VIEWS = 4;

/** Big triangle covering the screen (no diagonal seam). */
export function fullScreenTriangle(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  g.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return g;
}

const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const views = /* glsl */ `
uniform int uViewCount;
uniform vec4 uRect[${MAX_VIEWS}]; // x, y, w, h in uv
int rz_view(vec2 uv) {
  for (int i = 0; i < ${MAX_VIEWS}; i++) {
    if (i >= uViewCount) break;
    vec4 r = uRect[i];
    if (uv.x >= r.x && uv.x < r.x + r.z && uv.y >= r.y && uv.y < r.y + r.w) return i;
  }
  return -1;
}
vec2 rz_clampToView(vec2 uv, vec4 r, vec2 texel) {
  return clamp(uv, r.xy + texel * 0.5, r.xy + r.zw - texel * 0.5);
}
`;

const rectArray = () => Array.from({ length: MAX_VIEWS }, () => new Vector4(0, 0, 1, 1));

// --- Depth of field --------------------------------------------------------------------------

export interface DofUniforms {
  [name: string]: { value: unknown };
  tColor: { value: Texture | null };
  tDepth: { value: Texture | null };
  uResolution: { value: Vector2 };
  uViewCount: { value: number };
  uRect: { value: Vector4[] };
  /** focal mm, f-stop, focus m, film height mm */
  uLens: { value: Vector4[] };
  uNearFar: { value: Vector2[] };
  uMaxCoc: { value: number };
}

export function createDofMaterial(taps: number): ShaderMaterial & { uniforms: DofUniforms } {
  const uniforms: DofUniforms = {
    tColor: { value: null },
    tDepth: { value: null },
    uResolution: { value: new Vector2(1, 1) },
    uViewCount: { value: 1 },
    uRect: { value: rectArray() },
    uLens: { value: Array.from({ length: MAX_VIEWS }, () => new Vector4(50, 2.8, 10, 24)) },
    uNearFar: { value: Array.from({ length: MAX_VIEWS }, () => new Vector2(0.1, 100)) },
    uMaxCoc: { value: 10 },
  };
  return new ShaderMaterial({
    name: 'realism-dof',
    defines: { TAPS: Math.max(1, taps) },
    uniforms,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform vec2 uResolution;
      uniform vec4 uLens[${MAX_VIEWS}];
      uniform vec2 uNearFar[${MAX_VIEWS}];
      uniform float uMaxCoc;
      varying vec2 vUv;
      ${views}
      ${cocGlsl}
      float rz_viewDepth(float d, vec2 nf) {
        float z = d * 2.0 - 1.0;
        return 2.0 * nf.x * nf.y / (nf.y + nf.x - z * (nf.y - nf.x));
      }
      void main() {
        vec4 centre = texture2D(tColor, vUv);
        int v = rz_view(vUv);
        float d = texture2D(tDepth, vUv).x;
        if (v < 0) { gl_FragColor = centre; return; }
        vec4 rect = uRect[v];
        vec4 lens = uLens[v];
        vec2 nf = uNearFar[v];
        float viewPx = rect.w * uResolution.y;
        float z = d >= 1.0 ? 1e6 : rz_viewDepth(d, nf);
        float coc = d >= 1.0 ? 0.0 : min(rz_cocPx(lens, z, viewPx), uMaxCoc);
        // Gather radius: this pixel's own blur, but never tiny, so a blurred foreground still
        // reaches over sharp pixels behind it.
        float radius = max(coc, uMaxCoc * 0.35);
        vec2 texel = 1.0 / uResolution;
        vec3 acc = centre.rgb;
        float wsum = 1.0;
        for (int k = 0; k < TAPS; k++) {
          float fk = float(k);
          float r = sqrt((fk + 0.5) / float(TAPS)) * radius;
          float a = fk * 2.39996323; // golden angle
          vec2 tuv = rz_clampToView(vUv + vec2(cos(a), sin(a)) * r * texel, rect, texel);
          float td = texture2D(tDepth, tuv).x;
          float tz = td >= 1.0 ? 1e6 : rz_viewDepth(td, nf);
          float tc = td >= 1.0 ? 0.0 : min(rz_cocPx(lens, tz, viewPx), uMaxCoc);
          // A tap behind this pixel may not blur over it more than this pixel is blurred.
          if (tz > z) tc = min(tc, coc);
          float w = smoothstep(r - 1.0, r + 0.5, tc);
          acc += texture2D(tColor, tuv).rgb * w;
          wsum += w;
        }
        gl_FragColor = vec4(acc / wsum, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  }) as ShaderMaterial & { uniforms: DofUniforms };
}

// --- Motion blur -----------------------------------------------------------------------------

export interface BlurUniforms {
  [name: string]: { value: unknown };
  tColor: { value: Texture | null };
  tDepth: { value: Texture | null };
  uResolution: { value: Vector2 };
  uViewCount: { value: number };
  uRect: { value: Vector4[] };
  uInvViewProj: { value: Matrix4[] };
  uPrevViewProj: { value: Matrix4[] };
  /** Frame motion -> shutter-open motion, times the fast-move fade (0 = no blur). */
  uBlurScale: { value: number[] };
  uMaxPx: { value: number };
}

export function createBlurMaterial(samples: number): ShaderMaterial & { uniforms: BlurUniforms } {
  const uniforms: BlurUniforms = {
    tColor: { value: null },
    tDepth: { value: null },
    uResolution: { value: new Vector2(1, 1) },
    uViewCount: { value: 1 },
    uRect: { value: rectArray() },
    uInvViewProj: { value: Array.from({ length: MAX_VIEWS }, () => new Matrix4()) },
    uPrevViewProj: { value: Array.from({ length: MAX_VIEWS }, () => new Matrix4()) },
    uBlurScale: { value: Array.from({ length: MAX_VIEWS }, () => 0) },
    uMaxPx: { value: 24 },
  };
  return new ShaderMaterial({
    name: 'realism-motion-blur',
    defines: { SAMPLES: Math.max(2, samples) },
    uniforms,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform vec2 uResolution;
      uniform mat4 uInvViewProj[${MAX_VIEWS}];
      uniform mat4 uPrevViewProj[${MAX_VIEWS}];
      uniform float uBlurScale[${MAX_VIEWS}];
      uniform float uMaxPx;
      varying vec2 vUv;
      ${views}
      void main() {
        vec4 centre = texture2D(tColor, vUv);
        int v = rz_view(vUv);
        float d = texture2D(tDepth, vUv).x;
        if (v < 0 || d >= 1.0) { gl_FragColor = centre; return; }
        float scale = uBlurScale[v];
        if (scale <= 0.0) { gl_FragColor = centre; return; }
        vec4 rect = uRect[v];
        vec2 local = (vUv - rect.xy) / rect.zw;
        vec4 ndc = vec4(local * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
        vec4 world = uInvViewProj[v] * ndc;
        world /= world.w;
        vec4 prev = uPrevViewProj[v] * world;
        prev /= prev.w;
        vec2 vel = (ndc.xy - prev.xy) * 0.5 * rect.zw * scale; // uv over the shutter
        float lenPx = length(vel * uResolution);
        if (lenPx < 0.5) { gl_FragColor = centre; return; }
        if (lenPx > uMaxPx) vel *= uMaxPx / lenPx;
        vec2 texel = 1.0 / uResolution;
        vec3 acc = vec3(0.0);
        for (int i = 0; i < SAMPLES; i++) {
          float t = float(i) / float(SAMPLES - 1) - 0.5;
          acc += texture2D(tColor, rz_clampToView(vUv + vel * t, rect, texel)).rgb;
        }
        gl_FragColor = vec4(acc / float(SAMPLES), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  }) as ShaderMaterial & { uniforms: BlurUniforms };
}

// --- Grade -----------------------------------------------------------------------------------

/** The grade as a GLSL function, so other composites (StoryRenderer) can apply the same one. */
export const gradeGlsl = /* glsl */ `
uniform sampler3D tLut;
uniform float uLutSize;
uniform float uLutIntensity;
uniform vec2 uGradeResolution;
uniform float uPixelRatio;
uniform float uGrainAmount;
uniform float uGrainSize;
uniform float uGrainChroma;
uniform vec2 uGrainResponse; // shadows, highlights
uniform float uGrainFrame;
uniform vec3 uVignette; // amount, start, end
uniform float uDither;

float rz_hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float rz_valueNoise(vec2 p, float seed) {
  vec2 i = floor(p);
  vec2 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  float a = rz_hash(vec3(i, seed));
  float b = rz_hash(vec3(i + vec2(1.0, 0.0), seed));
  float c = rz_hash(vec3(i + vec2(0.0, 1.0), seed));
  float d = rz_hash(vec3(i + vec2(1.0, 1.0), seed));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y) * 2.0 - 1.0;
}
/** Display-referred colour in, graded colour out (fragCoord in target pixels, uv 0..1). */
vec3 rz_grade(vec3 c, vec2 fragCoord, vec2 uv) {
  vec3 uvw = clamp(c, 0.0, 1.0) * ((uLutSize - 1.0) / uLutSize) + 0.5 / uLutSize;
  c = mix(c, texture(tLut, uvw).rgb, uLutIntensity);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec2 gp = fragCoord / (uGrainSize * uPixelRatio);
  float seed = uGrainFrame * 7.31;
  float g = rz_valueNoise(gp, seed) * 0.7 + rz_valueNoise(gp * 2.1 + 17.0, seed) * 0.3;
  vec3 gc = vec3(rz_valueNoise(gp + 3.1, seed + 1.0), rz_valueNoise(gp + 5.7, seed + 2.0), rz_valueNoise(gp + 9.3, seed + 3.0));
  vec3 grain = mix(vec3(g), gc, uGrainChroma);
  float response = mix(uGrainResponse.x, uGrainResponse.y, smoothstep(0.15, 0.85, l));
  c += grain * uGrainAmount * response;
  vec2 aspect = vec2(uGradeResolution.x / uGradeResolution.y, 1.0);
  float r = length((uv - 0.5) * aspect) / length(0.5 * aspect);
  c *= 1.0 - uVignette.x * smoothstep(uVignette.y, uVignette.z, r);
  c += (rz_hash(vec3(fragCoord, seed + 11.0)) - rz_hash(vec3(fragCoord + 1.3, seed + 13.0))) * uDither / 255.0;
  return c;
}
`;

export interface GradeUniforms {
  [name: string]: { value: unknown };
  tColor: { value: Texture | null };
  tLut: { value: Data3DTexture | null };
  uLutSize: { value: number };
  uLutIntensity: { value: number };
  uGradeResolution: { value: Vector2 };
  uPixelRatio: { value: number };
  uGrainAmount: { value: number };
  uGrainSize: { value: number };
  uGrainChroma: { value: number };
  uGrainResponse: { value: Vector2 };
  uGrainFrame: { value: number };
  uVignette: { value: [number, number, number] };
  uDither: { value: number };
}

export function createGradeUniforms(): Omit<GradeUniforms, 'tColor'> {
  const g = GRADE;
  return {
    tLut: { value: null },
    uLutSize: { value: 33 },
    uLutIntensity: { value: 0 },
    uGradeResolution: { value: new Vector2(1, 1) },
    uPixelRatio: { value: 1 },
    uGrainAmount: { value: g.grain.amount },
    uGrainSize: { value: g.grain.size },
    uGrainChroma: { value: g.grain.chroma },
    uGrainResponse: { value: new Vector2(g.grain.shadows, g.grain.highlights) },
    uGrainFrame: { value: 0 },
    uVignette: { value: [g.vignette.amount, g.vignette.start, g.vignette.end] },
    uDither: { value: g.dither },
  };
}

export function createGradeMaterial(): ShaderMaterial & { uniforms: GradeUniforms } {
  const uniforms = { tColor: { value: null }, ...createGradeUniforms() } as GradeUniforms;
  return new ShaderMaterial({
    name: 'realism-grade',
    uniforms,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      precision highp sampler3D;
      uniform sampler2D tColor;
      varying vec2 vUv;
      ${gradeGlsl}
      void main() {
        vec3 c = texture2D(tColor, vUv).rgb;
        gl_FragColor = vec4(rz_grade(c, gl_FragCoord.xy, vUv), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  }) as ShaderMaterial & { uniforms: GradeUniforms };
}
