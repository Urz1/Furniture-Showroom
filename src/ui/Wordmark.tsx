import { brand } from '@/content/brand';

/** Simple SVG text wordmark from brand.ts. */
export function Wordmark() {
  return (
    <svg className="wordmark" viewBox="0 0 140 28" role="img" aria-label={brand.name}>
      <text
        x="0"
        y="21"
        fontSize="22"
        letterSpacing="0.06em"
        fill="currentColor"
        fontFamily="var(--font-serif)"
      >
        {brand.wordmark}
      </text>
    </svg>
  );
}
