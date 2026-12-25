/**
 * "Drag to look around" is shown once per visit: the first time the exploded table can be
 * orbited. It is dismissed by a drag or by scrolling on past the hold. Plain state (no React).
 */
const KEY = 'orbitHintSeen';

export const orbitHint = {
  seen: false,
  loaded: false,
};

function load(): void {
  if (orbitHint.loaded) return;
  orbitHint.loaded = true;
  try {
    orbitHint.seen = sessionStorage.getItem(KEY) === '1';
  } catch {
    // Storage blocked (private mode): show it once per page load instead.
  }
}

export function orbitHintSeen(): boolean {
  load();
  return orbitHint.seen;
}

export function markOrbitHintSeen(): void {
  load();
  if (orbitHint.seen) return;
  orbitHint.seen = true;
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    // See load().
  }
}
