'use client';

import { Html, Line } from '@react-three/drei';
import { useFrame, type RootState } from '@react-three/fiber';
import { useRef, type ComponentRef } from 'react';
import { Vector3, type Camera, type Object3D } from 'three';
import { copy } from '@/content/copy';
import { smoothstep } from '@/story/chapters';
import { storyState } from '@/story/storyState';
import { WORKSHOP } from './config';
import { edgeShift } from './labelEdge';
import { FLOOR_Y, TABLE_SIZE } from './layout';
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
  /** Screen width the label widths were measured at (0 = measure again). */
  measuredAt: number;
}

/** Each label's width (px), measured when the diagram appears and when the screen width changes. */
const widths: number[] = [];
/** Scratch vector for projecting the anchors (no allocation per frame). */
const scratch = new Vector3();
/** Two reused [x, y] results per label, and which one drei's Html holds. Html keeps the array
 *  it last accepted and compares the next against it (moves under HTML_EPS are ignored), so a
 *  new position goes in the other array, and an unchanged one returns the held array as is. */
const positions: [number, number][][] = [];
const held: number[] = [];
/** drei Html's own threshold (px) for a position change. */
const HTML_EPS = 0.001;

/**
 * drei Html's calculatePosition for label `i`: its default projection (the anchor's screen
 * point), then nudged inward only as far as keeps the whole label inside the screen sides, so a
 * label near the edge of a narrow phone slides in rather than being cut.
 */
function labelPosition(i: number) {
  positions[i] = [
    [0, 0],
    [0, 0],
  ];
  held[i] = 0;
  return (obj: Object3D, camera: Camera, size: { width: number; height: number }) => {
    scratch.setFromMatrixPosition(obj.matrixWorld).project(camera);
    const x0 = (scratch.x + 1) * 0.5 * size.width;
    const x = x0 + edgeShift(x0, widths[i] ?? 0, size.width, d.edgeMargin);
    const y = (1 - scratch.y) * 0.5 * size.height;
    const last = positions[i]![held[i]!]!;
    if (Math.abs(last[0] - x) <= HTML_EPS && Math.abs(last[1] - y) <= HTML_EPS) return last;
    held[i] = 1 - held[i]!;
    const out = positions[i]![held[i]!]!;
    out[0] = x;
    out[1] = y;
    return out;
  };
}

function applyDiagram(r: Refs, state: RootState): void {
  const p = storyState.progress;
  const a =
    smoothstep(d.fadeIn[0], d.fadeIn[1], p) * (1 - smoothstep(d.fadeOut[0], d.fadeOut[1], p));
  const shown = a > 0.001;
  const vis = shown ? 'visible' : 'hidden';
  const width = state.size.width;
  // Widths: one layout read per appearance and per screen width, never every frame.
  const measure = shown && r.measuredAt !== width;
  for (let i = 0; i < r.labels.length; i++) {
    const el = r.labels[i];
    if (!el) continue;
    el.style.opacity = String(a);
    el.style.visibility = vis;
    // Also while a width is still 0: drei keeps a label display:none for its first frames.
    if (measure || (shown && !widths[i])) widths[i] = el.offsetWidth;
  }
  r.measuredAt = shown ? width : 0;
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
  const refs = useRef<Refs>({ labels: [], line: null, measuredAt: 0 });
  useFrame((state) => applyDiagram(refs.current, state));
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
  let pi = 0;
  return (
    <>
      {LABELS.map((l) => (
        <Html
          key={l.key}
          position={l.at}
          zIndexRange={[2, 2]}
          pointerEvents="none"
          calculatePosition={labelPosition(pi++)}
        >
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
        <Html
          key={dim.key}
          position={dim.label}
          zIndexRange={[2, 2]}
          pointerEvents="none"
          calculatePosition={labelPosition(pi++)}
        >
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
