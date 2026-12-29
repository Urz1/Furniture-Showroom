'use client';

import { Heart } from './Heart';
import { shortlist, useShortlist } from './shortlist';

/** The heart on a photo: saves it to (or removes it from) the visitor's shortlist. */
export function SaveButton({
  id,
  name,
  text,
  className = 'save',
  showLabel = false,
}: {
  id: string;
  /** The photo, for the button's label (its alt text). */
  name: string;
  text: { save: string; saved: string; saveLabel: string; unsaveLabel: string };
  className?: string;
  /** Show "Save"/"Saved" beside the heart (the viewer); plates show the heart alone. */
  showLabel?: boolean;
}) {
  const saved = useShortlist().includes(id);
  return (
    <button
      type="button"
      className={className}
      aria-pressed={saved}
      aria-label={(saved ? text.unsaveLabel : text.saveLabel).replace('{name}', name)}
      data-saved={saved || undefined}
      onClick={(e) => {
        e.stopPropagation();
        shortlist.toggle(id);
      }}
    >
      <Heart filled={saved} />
      {showLabel && <span aria-hidden="true">{saved ? text.saved : text.save}</span>}
    </button>
  );
}
