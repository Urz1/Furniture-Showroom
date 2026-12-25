/**
 * Off-screen targets that hold exactly what the screen would show.
 *
 * three.js tone-maps and converts to sRGB inside each material only when it renders to the screen
 * (or to an XR target): renderer.toneMapping is ignored for ordinary render targets, and
 * post-processing then tone-maps afterwards in linear space. The forest relies on the on-screen
 * order (fog is mixed after tone mapping, see src/scenes/forest/fogGlow.ts), so a linear target
 * would visibly change it.
 *
 * Marking the target `isXRRenderTarget` selects three's documented XR rule instead: tone mapping
 * and output colour space (the texture's, sRGB here) are applied in-material, and storage is
 * plain RGBA8 holding the encoded values. A full-screen pass can then show or blend these
 * textures as they are. e2e/grain.spec.ts checks that a frame through a display target matches
 * the direct render.
 */
import {
  DepthTexture,
  LinearFilter,
  SRGBColorSpace,
  UnsignedByteType,
  UnsignedIntType,
  WebGLRenderTarget,
} from 'three';

export function createDisplayTarget(): WebGLRenderTarget {
  const target = new WebGLRenderTarget(1, 1, {
    type: UnsignedByteType,
    colorSpace: SRGBColorSpace,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: false,
    depthBuffer: true,
    depthTexture: new DepthTexture(1, 1, UnsignedIntType),
  });
  (target as WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;
  // Plain RGBA8 (not SRGB8_ALPHA8): the shader already wrote sRGB-encoded values; store them as is.
  target.texture.internalFormat = 'RGBA8';
  return target;
}
