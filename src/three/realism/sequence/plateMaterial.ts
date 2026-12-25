/**
 * Materials for filmed frames inside the three.js scene. Frames are display-referred (they come
 * out of a real camera), so they skip tone mapping and are only re-encoded for the output, then
 * graded with everything else (RealismRenderer). A colourist-style match (MATCH in config.ts)
 * lines a clip up with the CG first.
 *
 * - backplate: the clip fills a view behind everything (cover-fit), depth stays at 1, so the
 *   lens and shutter passes leave it alone (the clip carries its own).
 * - element: an additive plane for elements shot on black (dust, sawdust). It samples a whole clip
 *   held on the GPU (ElementClip): two layers of the loop, half a loop apart, crossfade so the
 *   loop point never shows.
 */
import {
  AdditiveBlending,
  NormalBlending,
  ShaderMaterial,
  Vector3,
  Vector4,
  type DataArrayTexture,
  type Texture,
} from 'three';
import { MATCH } from '../config';

export interface PlateUniforms {
  [name: string]: { value: unknown };
  tFrame: { value: Texture | null };
  tFrameB: { value: Texture | null };
  /** Weight of tFrameB (element loop crossfade). */
  uMix: { value: number };
  /** uv scale (xy) and offset (zw) for cover-fit. */
  uCover: { value: Vector4 };
  uExposure: { value: number };
  uBlack: { value: number };
  uSaturation: { value: number };
  uIntensity: { value: number };
  uTint: { value: Vector3 };
  /** Element only: luminance below this is treated as black (compression noise floor). */
  uFloor: { value: number };
  /** Element only: share of the plane's edge that fades out (no visible frame border). */
  uEdge: { value: number };
  uOpacity: { value: number };
}

const common = /* glsl */ `
  uniform sampler2D tFrame;
  uniform sampler2D tFrameB;
  uniform float uMix;
  uniform vec4 uCover;
  uniform float uExposure;
  uniform float uBlack;
  uniform float uSaturation;
  uniform float uIntensity;
  uniform vec3 uTint;
  uniform float uFloor;
  uniform float uEdge;
  uniform float uOpacity;
  varying vec2 vUv;
  vec3 rz_frame(vec2 uv) {
    // ImageBitmaps upload unflipped: row 0 is the top of the frame.
    vec2 st = vec2(uv.x, 1.0 - uv.y) * uCover.xy + uCover.zw;
    vec3 a = texture2D(tFrame, st).rgb;
    if (uMix > 0.0) a = mix(a, texture2D(tFrameB, st).rgb, uMix);
    return a;
  }
  vec3 rz_match(vec3 lin) {
    lin *= exp2(uExposure);
    float l = dot(lin, vec3(0.2126, 0.7152, 0.0722));
    lin = max(vec3(0.0), mix(vec3(l), lin, uSaturation));
    return lin + uBlack;
  }
`;

function uniforms(source: 'footage' | 'element'): PlateUniforms {
  const m = MATCH[source];
  return {
    tFrame: { value: null },
    tFrameB: { value: null },
    uMix: { value: 0 },
    uCover: { value: new Vector4(1, 1, 0, 0) },
    uExposure: { value: m.exposure },
    uBlack: { value: m.black },
    uSaturation: { value: m.saturation },
    uIntensity: { value: 1 },
    uTint: { value: new Vector3(1, 1, 1) },
    uFloor: { value: 0.02 },
    uEdge: { value: 0.12 },
    uOpacity: { value: 1 },
  };
}

export function createBackplateMaterial(): ShaderMaterial & { uniforms: PlateUniforms } {
  return new ShaderMaterial({
    name: 'realism-backplate',
    uniforms: uniforms('footage'),
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // Clip space, at the far plane: behind everything, depth buffer untouched.
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${common}
      void main() {
        gl_FragColor = vec4(rz_match(rz_frame(vUv)) * uIntensity, 1.0);
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: NormalBlending,
  }) as ShaderMaterial & { uniforms: PlateUniforms };
}

export interface ElementUniforms {
  [name: string]: { value: unknown };
  /** The whole clip, one grey layer per frame (ElementClip). */
  tClip: { value: DataArrayTexture | null };
  /** Layers shown: two points of the loop half a loop apart, crossfaded by uMix. */
  uLayerA: { value: number };
  uLayerB: { value: number };
  uMix: { value: number };
  uExposure: { value: number };
  uBlack: { value: number };
  uIntensity: { value: number };
  uTint: { value: Vector3 };
  /** Luminance below this is treated as black (compression noise floor). */
  uFloor: { value: number };
  /** Share of the plane's edge that fades out (no visible frame border). */
  uEdge: { value: number };
  uOpacity: { value: number };
}

export function createElementMaterial(): ShaderMaterial & { uniforms: ElementUniforms } {
  const m = MATCH.element;
  const u: ElementUniforms = {
    tClip: { value: null },
    uLayerA: { value: 0 },
    uLayerB: { value: 0 },
    uMix: { value: 0 },
    uExposure: { value: m.exposure },
    uBlack: { value: m.black },
    uIntensity: { value: 1 },
    uTint: { value: new Vector3(1, 1, 1) },
    uFloor: { value: 0.02 },
    uEdge: { value: 0.12 },
    uOpacity: { value: 1 },
  };
  return new ShaderMaterial({
    name: 'realism-element',
    uniforms: u,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform highp sampler2DArray tClip;
      uniform float uLayerA;
      uniform float uLayerB;
      uniform float uMix;
      uniform float uExposure;
      uniform float uBlack;
      uniform float uIntensity;
      uniform vec3 uTint;
      uniform float uFloor;
      uniform float uEdge;
      uniform float uOpacity;
      varying vec2 vUv;
      // Layers hold sRGB-encoded grey (an R8 texture cannot be sampled as sRGB): decode here.
      float rz_lin(float v) {
        return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4);
      }
      void main() {
        // Row 0 of each layer is the top of the frame.
        vec2 st = vec2(vUv.x, 1.0 - vUv.y);
        float g = rz_lin(texture(tClip, vec3(st, uLayerA)).r);
        if (uMix > 0.0) g = mix(g, rz_lin(texture(tClip, vec3(st, uLayerB)).r), uMix);
        // Grey clip: saturation does not apply.
        float c = g * exp2(uExposure) + uBlack;
        // Shot on black: light only. Lift the compression noise floor to true black.
        c = max(0.0, c - uFloor) / (1.0 - uFloor);
        vec2 e = smoothstep(vec2(0.0), vec2(uEdge), vUv) * smoothstep(vec2(0.0), vec2(uEdge), 1.0 - vUv);
        gl_FragColor = vec4(vec3(c) * uTint * uIntensity * uOpacity * e.x * e.y, 1.0);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
    blending: AdditiveBlending,
  }) as ShaderMaterial & { uniforms: ElementUniforms };
}

/**
 * Point the material at loop position `pos` (frames) of `clip`: two layers half a loop apart,
 * crossfaded so the loop point never shows. Returns false while no frame is loaded yet.
 */
export function showElementFrame(
  material: { uniforms: ElementUniforms },
  clip: { frameCount: number; nearest: (i: number) => number; texture: DataArrayTexture },
  pos: number,
): boolean {
  const n = clip.frameCount;
  const posA = ((pos % n) + n) % n;
  const a = clip.nearest(posA);
  const b = clip.nearest((posA + n / 2) % n);
  if (a < 0 || b < 0) return false;
  const u = material.uniforms;
  u.tClip.value = clip.texture;
  u.uLayerA.value = a;
  u.uLayerB.value = b;
  // B carries the picture while A passes its loop point, and the other way round.
  u.uMix.value = (Math.cos((2 * Math.PI * posA) / n) + 1) / 2;
  return true;
}

/** uv scale / offset so a frame of `frame` aspect covers a view of `view` aspect (centred). */
export function coverFit(frameAspect: number, viewAspect: number, out: Vector4): Vector4 {
  if (viewAspect > frameAspect) {
    const s = frameAspect / viewAspect;
    return out.set(1, s, 0, (1 - s) / 2);
  }
  const s = viewAspect / frameAspect;
  return out.set(s, 1, (1 - s) / 2, 0);
}
