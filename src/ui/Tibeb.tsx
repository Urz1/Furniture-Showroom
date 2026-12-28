import type { CSSProperties } from 'react';
import { TIBEB_ASPECT, tibebUrl } from './tibebPattern';

/** Band heights (px) per size. */
const HEIGHTS = { thin: 10, band: 16 } as const;

/**
 * A tibeb border band (src/ui/tibebPattern.ts): decoration only, hidden from screen readers.
 * `woven` lays it on the cream ground like a strip of cloth; without it the threads sit on the
 * page.
 */
export function Tibeb({
  size = 'thin',
  woven = false,
  className,
}: {
  size?: keyof typeof HEIGHTS;
  woven?: boolean;
  className?: string;
}) {
  const h = HEIGHTS[size];
  const style = {
    '--tibeb-h': `${h}px`,
    backgroundImage: tibebUrl(woven),
    backgroundSize: `${h * TIBEB_ASPECT}px ${h}px`,
  } as CSSProperties;
  return (
    <div
      className={className ? `tibeb ${className}` : 'tibeb'}
      data-woven={woven ? '' : undefined}
      style={style}
      aria-hidden="true"
    />
  );
}
