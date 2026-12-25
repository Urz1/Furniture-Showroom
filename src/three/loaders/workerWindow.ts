/// <reference lib="webworker" />
/**
 * Import first in any worker that imports three. Next compiles `typeof window` to "object" in
 * client bundles, workers included, so three's guarded `window.__THREE__` check runs unguarded
 * and throws "window is not defined" while the worker loads. Pointing `window` at the worker's
 * global makes that check harmless.
 */
const g = globalThis as unknown as { window?: unknown };
if (g.window === undefined) g.window = globalThis;
export {};
