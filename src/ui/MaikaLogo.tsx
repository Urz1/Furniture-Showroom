import { useId } from 'react';
import { brand } from '@/content/brand';

/**
 * Maika Furniture's logo, redrawn from their showroom sign and flyer (assets-src/maika, frames
 * 22, 48 and 77): a circular saw blade cut like a log's end, half hidden behind a blue door
 * frame, an opening rust-brown door, then "Maika" with a diamond over the i, a blue rule,
 * "Furniture" and "SINCE 1987". Cleaned up: even strokes, a regular blade, balanced spacing.
 * Check it against Maika's master file when it arrives (brand.logo).
 *
 * - variant "colour": the brand colours (for light backgrounds).
 * - variant "mono": every part in currentColor (dark photos, the story's overlay).
 * - mark: the blade, frame and door only (small sizes, the favicon).
 * The lettering is set in the self-hosted sans (Manrope); textLength pins each line's width, so
 * the layout holds while the font loads.
 */

/** Logo colours, sampled from the sign and flyer and evened out. */
export const LOGO_COLOURS = {
  brown: '#6a3522',
  blue: '#2479c2',
  ink: '#2a2420',
  /** The blade's face (the log's end grain) on the colour logo. */
  face: '#f1e6d8',
} as const;

/** Geometry (SVG units): the mark sits in 0..96, the lettering after it. */
const G = {
  blade: { cx: 36, cy: 60, rOut: 31, rIn: 26.5, teeth: 22, rings: [21, 15.5, 10.5, 5.5] },
  /** The blade shows only left of the frame (it is "behind" the doorway). */
  clipRight: 50,
  frame: { x: 50, top: 14, bottom: 106, right: 92, stroke: 5.5 },
  /** The door swings toward us: its free (right) edge is taller. A gap keeps it off the frame. */
  door: [
    [57, 26],
    [86, 18.5],
    [86, 105],
    [57, 98],
  ],
  knob: { cx: 62.5, cy: 61, r: 1.8 },
  word: { x: 104, y: 72, size: 56, length: 170 },
  /** The diamond over the i, centred above its stem. */
  dot: { cx: 199, cy: 32, half: 5 },
  rule: { x1: 107, x2: 170, y: 88, stroke: 3.4 },
  sub: { x: 274, y: 95, size: 21, length: 96 },
  since: { x: 274, y: 110, size: 9.5, length: 66 },
  viewBox: { w: 280, h: 116 },
} as const;

/** The saw blade's outline: a tooth every 360/teeth degrees, raked one way. */
function bladePath(): string {
  const { cx, cy, rOut, rIn, teeth } = G.blade;
  const step = (Math.PI * 2) / teeth;
  const pt = (r: number, a: number) =>
    `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  let d = '';
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    d += `${i ? 'L' : 'M'}${pt(rOut, a)} L${pt(rIn, a + step * 0.7)} `;
  }
  return `${d}Z`;
}
const BLADE = bladePath();

export function MaikaLogo({
  variant = 'colour',
  mark = false,
  className,
  title = brand.name,
}: {
  variant?: 'colour' | 'mono';
  mark?: boolean;
  className?: string;
  title?: string;
}) {
  const c = variant === 'colour';
  const brown = c ? LOGO_COLOURS.brown : 'currentColor';
  const blue = c ? LOGO_COLOURS.blue : 'currentColor';
  const ink = c ? LOGO_COLOURS.ink : 'currentColor';
  const face = c ? LOGO_COLOURS.face : 'none';
  // Unique per instance: the header and the hero can both show the logo on one page.
  const clipId = `maika-blade${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  const maskId = `${clipId}-cut`;
  const { blade, frame, door, knob, word, dot, rule, sub, since, viewBox } = G;
  const width = mark ? 96 : viewBox.w;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${width} ${viewBox.h}`}
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width={G.clipRight} height={viewBox.h} />
        </clipPath>
        {/* The blade in one colour: the teeth band and the rings, the end grain cut out (so it
            reads on any background). */}
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={viewBox.h}>
          <path d={BLADE} fill="#fff" />
          <circle cx={blade.cx} cy={blade.cy} r={blade.rIn - 2} fill="#000" />
          {blade.rings.map((r, i) => (
            <circle
              key={r}
              cx={blade.cx}
              cy={blade.cy}
              r={r}
              fill="none"
              stroke="#fff"
              strokeWidth={i === 0 ? 1.6 : 1.2}
            />
          ))}
          <circle cx={blade.cx} cy={blade.cy} r={2} fill="#fff" />
        </mask>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {c && <circle cx={blade.cx} cy={blade.cy} r={blade.rIn - 1} fill={face} />}
        <rect
          x="0"
          y="0"
          width={G.clipRight}
          height={viewBox.h}
          fill={brown}
          mask={`url(#${maskId})`}
        />
      </g>
      <path
        d={`M${frame.x} ${frame.bottom} V${frame.top} H${frame.right}`}
        fill="none"
        stroke={blue}
        strokeWidth={frame.stroke}
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <polygon points={door.map((p) => p.join(',')).join(' ')} fill={brown} />
      {/* The knob: a light dot on the colour logo (left out of the one-colour logo). */}
      {c && <circle cx={knob.cx} cy={knob.cy} r={knob.r} fill={LOGO_COLOURS.face} />}
      {!mark && (
        <g fontFamily="var(--font-sans)">
          <text
            x={word.x}
            y={word.y}
            fontSize={word.size}
            fontWeight={800}
            fill={brown}
            textLength={word.length}
            lengthAdjust="spacingAndGlyphs"
          >
            {/* Dotless i: the diamond below stands in for its dot, as on the sign. */}
            Ma{'\u0131'}ka
          </text>
          <rect
            x={dot.cx - dot.half}
            y={dot.cy - dot.half}
            width={dot.half * 2}
            height={dot.half * 2}
            transform={`rotate(45 ${dot.cx} ${dot.cy})`}
            fill={brown}
          />
          <line
            x1={rule.x1}
            x2={rule.x2}
            y1={rule.y}
            y2={rule.y}
            stroke={blue}
            strokeWidth={rule.stroke}
            strokeLinecap="round"
          />
          <text
            x={sub.x}
            y={sub.y}
            fontSize={sub.size}
            fontWeight={700}
            fill={blue}
            textAnchor="end"
            textLength={sub.length}
            lengthAdjust="spacingAndGlyphs"
          >
            Furniture
          </text>
          <text
            x={since.x}
            y={since.y}
            fontSize={since.size}
            fontWeight={800}
            fill={ink}
            textAnchor="end"
            textLength={since.length}
            lengthAdjust="spacing"
          >
            SINCE 1987
          </text>
        </g>
      )}
    </svg>
  );
}
