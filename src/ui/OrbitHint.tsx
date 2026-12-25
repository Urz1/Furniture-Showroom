/**
 * "Drag to look around": shown once, over the exploded table (the scroll engine toggles
 * data-visible; src/story/orbitHint.ts remembers it was seen). Decorative for assistive tech:
 * the orbit is an optional extra view.
 */
export function OrbitHint({ text }: { text: string }) {
  return (
    <p className="orbit-hint" data-orbit-hint aria-hidden="true">
      {text}
    </p>
  );
}
