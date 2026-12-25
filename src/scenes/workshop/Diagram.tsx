'use client';

import { Html, Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, type ComponentRef } from 'react';
import { copy } from '@/content/copy';
import { smoothstep } from '@/story/chapters';
import { storyState } from '@/story/storyState';
import { WORKSHOP } from './config';
import { FLOOR_Y, HERO_PRODUCT, TABLE_SIZE } from './layout';
import { LEG_HEIGHT, TABLE_PARTS, type Vec3 } from './table';

const d = WORKSHOP.diagram;
const tn = WORKSHOP.table.tenon;
const part = (id: string) => TABLE_PARTS.find((p) => p.id === id)!;
const right = part('top-right').exploded;
/** The camera sees the exploded table from its right side: label the parts facing it. */
const apron = part('apron-right');
const leg = part('leg-back-right').exploded;
const apronEnd = apron.exploded.p[2] + apron.size[2] / 2 - tn.length / 2;

/** Label anchors (exploded poses, workshop frame), nudged off their parts. */
const LABELS: { key: string; at: Vec3; text: string; sub?: string }[] = [
  {
    key: 'top',
    at: [right.p[0], right.p[1] + d.offset, right.p[2] + TABLE_SIZE.length / 4],
    text: copy.diagram.top,
    sub: `${HERO_PRODUCT.wood.localName}, ${HERO_PRODUCT.wood.species}`,
  },
  {
    // Above the apron's front tenon.
    key: 'joint',
    at: [apron.exploded.p[0], apron.exploded.p[1] + d.offset * 0.6, apronEnd],
    text: copy.diagram.joint,
  },
  {
    // Below the apron, a quarter of the way along it.
    key: 'apron',
    at: [
      apron.exploded.p[0],
      apron.exploded.p[1] - d.offset * 0.7,
      apron.exploded.p[2] - apron.size[2] / 4,
    ],
    text: copy.diagram.apron,
  },
  {
    // Beside the back-right leg, in its upper third (clear of the story line at the bottom).
    key: 'leg',
    at: [leg.p[0] + d.offset, leg.p[1] + LEG_HEIGHT * d.legLabelRise, leg.p[2]],
    text: copy.diagram.leg,
  },
];

const cm = (m: number) => `${Math.round(m * 100)} cm`;
/** Dimension lines: the top's length beside it, the table's height beside the front-right leg. */
const lengthX = right.p[0] + WORKSHOP.plank.size[0] / 2 + d.offset;
const heightX = leg.p[0] + WORKSHOP.table.leg.size / 2 + d.offset;
const heightZ = leg.p[2] + d.offset;
const z0 = right.p[2] - TABLE_SIZE.length / 2;
const z1 = right.p[2] + TABLE_SIZE.length / 2;
const DIMENSIONS: { key: string; points: Vec3[]; label: Vec3; text: string }[] = [
  {
    key: 'length',
    points: [
      [lengthX, right.p[1], z0],
      [lengthX, right.p[1], z1],
    ],
    label: [lengthX + d.offset * 0.5, right.p[1], (z0 + z1) / 2],
    text: cm(TABLE_SIZE.length),
  },
  {
    key: 'height',
    points: [
      [heightX, FLOOR_Y, heightZ],
      [heightX, FLOOR_Y + TABLE_SIZE.height, heightZ],
    ],
    label: [heightX + d.offset * 0.5, FLOOR_Y + TABLE_SIZE.height / 2, heightZ],
    text: cm(TABLE_SIZE.height),
  },
];
/** Every dimension line and its end ticks (across, along x) as segment pairs: one draw call. */
const SEGMENTS: Vec3[] = DIMENSIONS.flatMap((dim) => [
  ...dim.points,
  ...dim.points.flatMap((p): Vec3[] => [
    [p[0] - d.tick / 2, p[1], p[2]],
    [p[0] + d.tick / 2, p[1], p[2]],
  ]),
]);

type LineRef = ComponentRef<typeof Line>;
interface Refs {
  labels: (HTMLElement | null)[];
  line: LineRef | null;
}

function applyDiagram(r: Refs): void {
  const p = storyState.progress;
  const a =
    smoothstep(d.fadeIn[0], d.fadeIn[1], p) * (1 - smoothstep(d.fadeOut[0], d.fadeOut[1], p));
  const vis = a > 0.001 ? 'visible' : 'hidden';
  for (const el of r.labels) {
    if (!el) continue;
    el.style.opacity = String(a);
    el.style.visibility = vis;
  }
  if (r.line) {
    r.line.material.opacity = a * d.lineOpacity;
    r.line.visible = a > 0.001;
  }
}

/**
 * The exploded view's drawing: thin dimension lines and a few labels (wood, joint, part names)
 * that fade in while the table hangs apart and fade out before it assembles. Text comes from
 * src/content (copy.diagram, the hero product's wood and size).
 */
export function Diagram() {
  const refs = useRef<Refs>({ labels: [], line: null });
  useFrame(() => applyDiagram(refs.current));
  const lineRef = (l: LineRef | null) => {
    refs.current.line = l;
  };
  let ti = 0;
  const labelRef = () => {
    const i = ti++;
    return (el: HTMLElement | null) => {
      refs.current.labels[i] = el;
    };
  };
  return (
    <>
      {LABELS.map((l) => (
        <Html key={l.key} position={l.at} zIndexRange={[2, 2]} pointerEvents="none">
          <p
            ref={labelRef()}
            className="diagram-label"
            style={{ opacity: 0, visibility: 'hidden' }}
          >
            {l.text}
            {l.sub && <span>{l.sub}</span>}
          </p>
        </Html>
      ))}
      <Line
        ref={lineRef}
        points={SEGMENTS}
        segments
        color={d.lineColour}
        lineWidth={1}
        transparent
        opacity={0}
        depthWrite={false}
        visible={false}
      />
      {DIMENSIONS.map((dim) => (
        <Html key={dim.key} position={dim.label} zIndexRange={[2, 2]} pointerEvents="none">
          <p
            ref={labelRef()}
            className="diagram-label diagram-dimension"
            style={{ opacity: 0, visibility: 'hidden' }}
          >
            {dim.text}
          </p>
        </Html>
      ))}
    </>
  );
}
