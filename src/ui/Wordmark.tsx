import { brand } from '@/content/brand';

/**
 * Text wordmark from brand.ts: the name in the serif with a small spaced sub-line ("Furniture"),
 * standing in until the client's logo file arrives (brand.logo is still a FILL marker).
 * currentColor, so it reads on dark and light scenes alike.
 */
export function Wordmark() {
  return (
    <svg
      className="wordmark"
      viewBox="0 0 140 28"
      role="img"
      aria-label={brand.name}
      fill="currentColor"
    >
      <text x="0" y="19" fontSize="21" letterSpacing="0.04em" fontFamily="var(--font-serif)">
        {brand.wordmark}
        {brand.wordmarkSub && (
          // Flows after the name, whatever the serif's width.
          <tspan
            dx="6"
            fontSize="8"
            letterSpacing="0.32em"
            fontFamily="var(--font-sans)"
            opacity="0.8"
          >
            {brand.wordmarkSub.toUpperCase()}
          </tspan>
        )}
      </text>
    </svg>
  );
}
