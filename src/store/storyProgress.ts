/**
 * Story progress 0..1 for HTML overlays that load before the 3D chunk (src/ui/RealMap.tsx).
 * src/story/scroll.ts writes it beside storyState.progress. It lives apart from storyState
 * because that module imports three.js, which must stay out of the initial JS (CLAUDE.md budget).
 */
export const storyProgress = { value: 0 };
