/**
 * PMREMGenerators kept for the page's life, one per renderer and light size, with their shaders
 * built up front.
 *
 * A generator made and disposed per use (the workshop's light, its reflections, each showroom
 * room's light) threw its shaders away each time, and one generator shared by lights of two sizes
 * rebuilt its blur shaders at every switch: on a phone without KHR_parallel_shader_compile each
 * rebuild was a 0.2-0.6 s stall as a scene came in (measured on a Mali-G68). warmPmrem() builds
 * every size's shaders once, as one queued GPU job each, while the poster still covers the canvas.
 *
 * The cost: each kept generator holds its blur target and a few small planes (about 6 MB of GPU
 * memory for 256, 1.5 MB for 128, and some 10 geometries each), for the page's life.
 */
import { PMREMGenerator, Scene, type WebGLRenderer } from 'three';
import { queueGpuWork } from '@/three/loaders/uploadQueue';

/** three's default PMREM size (fromScene), and what a 1024 px wide equirect light makes. */
export const PMREM_DEFAULT_SIZE = 256;

const generators = new WeakMap<WebGLRenderer, Map<number, PMREMGenerator>>();

/** The cube size three uses for a PMREM of `size` (a power of two, rounded down). */
const cubeSize = (size: number) => Math.pow(2, Math.floor(Math.log2(Math.max(16, size))));

/** Cube size of an equirect light `width` px wide (three uses a quarter of its width). */
export const equirectPmremSize = (width: number) => cubeSize(width / 4);

/**
 * The renderer's generator for PMREMs of `size` (fromScene's options.size, or
 * equirectPmremSize of the light). Never dispose it: dispose what it returns.
 */
export function pmremFor(gl: WebGLRenderer, size = PMREM_DEFAULT_SIZE): PMREMGenerator {
  let bySize = generators.get(gl);
  if (!bySize) {
    bySize = new Map();
    generators.set(gl, bySize);
  }
  const key = cubeSize(size);
  let g = bySize.get(key);
  if (!g) {
    g = new PMREMGenerator(gl);
    bySize.set(key, g);
  }
  return g;
}

/** Queues building the PMREM shaders (equirect, cube map, blur) for each size, one job each. */
export function warmPmrem(gl: WebGLRenderer, sizes: readonly number[]): () => void {
  const cancels = sizes.map((size) =>
    queueGpuWork(() => {
      const g = pmremFor(gl, size);
      // An empty scene through fromScene builds this size's blur and GGX shaders.
      g.fromScene(new Scene(), 0.02, 0.1, 100, { size: cubeSize(size) }).dispose();
      g.compileEquirectangularShader();
      g.compileCubemapShader();
    }),
  );
  return () => cancels.forEach((c) => c());
}
