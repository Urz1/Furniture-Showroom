'use client';

import { inspectControls } from '@/store/inspect';

/**
 * Keyboard route into inspect mode: one button per piece in a room (its branch's products).
 * Hidden until focused, so Tab walks the room's pieces (the other rooms' panels are inert):
 * focus gives the piece its hover lift, Enter lifts it, and focus comes back here on close.
 */
export function PieceButtons({
  pieces,
  label,
  open,
}: {
  /** The room's pieces (its branch's products, from the server). */
  pieces: readonly { slug: string; name: string }[];
  /** List label, and the button text with {name} filled in. */
  label: string;
  open: string;
}) {
  if (!pieces.length) return null;
  return (
    <ul className="room-panel__pieces" aria-label={label}>
      {pieces.map((p) => (
        <li key={p.slug}>
          <button
            type="button"
            className="room-panel__piece"
            onFocus={() => inspectControls.hover(p.slug)}
            onBlur={() => inspectControls.hover(null)}
            onClick={(e) => inspectControls.open(p.slug, e.currentTarget)}
          >
            {open.replace('{name}', p.name)}
          </button>
        </li>
      ))}
    </ul>
  );
}
