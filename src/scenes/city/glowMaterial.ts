/**
 * Additive point glows for the city: street lights along the main roads and the branch markers.
 * Size falls with distance down to a floor (`uMinSize` px); below it a point stays that size and
 * dims instead, so far lights read as fine warm dust. Fog is applied by hand (FogExp2 maths) so
 * the glows sink into the dusk air like the model does. `uFraction` keeps only part of the points
 * (by a hash of their position) on lower tiers.
 */
import { AdditiveBlending, Color, ShaderMaterial } from 'three';

const vertexShader = /* glsl */ `
uniform float uSize;
uniform float uMinSize;
uniform float uPixelRatio;
uniform float uTime;
uniform float uTwinkle;
uniform float uSpeed;
uniform float uFraction;
uniform float uFogDensity;
uniform float uDimFloor;
varying float vFade;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float h = hash(position);
  float d = max(-mv.z, 1e-3);
  float size = uSize * uPixelRatio / d;
  float floorSize = uMinSize * uPixelRatio;
  // Keep the light's energy when it is held at the floor size.
  float energy = size < floorSize ? (size * size) / (floorSize * floorSize) : 1.0;
  float keep = step(h, uFraction);
  gl_PointSize = keep * max(size, floorSize);
  float fog = exp(-uFogDensity * uFogDensity * d * d);
  float twinkle = 1.0 + uTwinkle * sin(uTime * uSpeed + h * 40.0);
  vFade = fog * twinkle * max(energy, uDimFloor);
  gl_Position = projectionMatrix * mv;
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uColour;
uniform float uOpacity;
uniform float uHalo;
varying float vFade;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
  if (r2 > 1.0) discard;
  // A bright core and a soft halo that fades to nothing at the edge of the point.
  float a = exp(-r2 * 14.0) + uHalo * exp(-r2 * 3.0) * (1.0 - r2);
  gl_FragColor = vec4(uColour * a * vFade * uOpacity, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface GlowOptions {
  colour: string;
  size: number;
  minSize: number;
  twinkle: number;
  speed: number;
  halo: number;
  /** Points held at the minimum size dim with distance, but never below this (1 = never). */
  dimFloor: number;
  /** Draw over everything (markers) or hide behind buildings (street lights). */
  overlay?: boolean;
}

export type GlowMaterial = ShaderMaterial & {
  uniforms: {
    uColour: { value: Color };
    uSize: { value: number };
    uMinSize: { value: number };
    uPixelRatio: { value: number };
    uTime: { value: number };
    uTwinkle: { value: number };
    uSpeed: { value: number };
    uFraction: { value: number };
    uFogDensity: { value: number };
    uDimFloor: { value: number };
    uOpacity: { value: number };
    uHalo: { value: number };
  };
};

export function createGlowMaterial(o: GlowOptions): GlowMaterial {
  return new ShaderMaterial({
    uniforms: {
      uColour: { value: new Color(o.colour) },
      uSize: { value: o.size },
      uMinSize: { value: o.minSize },
      uPixelRatio: { value: 1 },
      uTime: { value: 0 },
      uTwinkle: { value: o.twinkle },
      uSpeed: { value: o.speed },
      uFraction: { value: 1 },
      uFogDensity: { value: 0 },
      uDimFloor: { value: o.dimFloor },
      uOpacity: { value: 1 },
      uHalo: { value: o.halo },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    depthTest: !o.overlay,
    blending: AdditiveBlending,
  }) as GlowMaterial;
}

/** Per-frame values for a glow material (called from useFrame; allocates nothing). */
export function updateGlow(
  material: GlowMaterial,
  time: number,
  pixelRatio: number,
  fogDensity: number,
  opacity: number,
  fraction = 1,
): void {
  const u = material.uniforms;
  u.uTime.value = time;
  u.uPixelRatio.value = pixelRatio;
  u.uFogDensity.value = fogDensity;
  u.uOpacity.value = opacity;
  u.uFraction.value = fraction;
}
