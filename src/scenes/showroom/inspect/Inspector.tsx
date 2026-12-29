'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { easing } from 'maath';
import { useEffect } from 'react';
import {
  InstancedMesh,
  Object3D,
  Raycaster,
  Vector2,
  Vector3,
  type Intersection,
  type PerspectiveCamera,
} from 'three';
import { useAppStore } from '@/store/useAppStore';
import {
  inspectLayout,
  inspectRequest,
  requestInspect,
  PIECE_PARAM,
  registerInspectControls,
} from '@/store/inspect';
import { storyControls } from '@/story/controls';
import { storyState } from '@/story/storyState';
import { GRAIN_SURFACE } from '@/story/timeline';
import { ROOMS } from '../layout';
import { INSPECT } from './config';
import {
  chairPull,
  frameInspect,
  pickables,
  predictedCard,
  stageFor,
  swingOf,
  turnRadius,
  turnsFully,
  type Pickable,
  type Stage,
} from './geometry';
import { pieceRegistry, registerPiece, type PieceEntry } from './registry';
import { worlds } from '@/three/post/worlds';

const Y = new Vector3(0, 1, 0);

/** Inspect state: plain module data (the render loop reads it; React never re-renders on it). */
const ins = {
  entry: null as PieceEntry | null,
  stage: null as Stage | null,
  /** Chairs pushed back while the hero table is up. */
  chairs: [] as PieceEntry[],
  active: false,
  /** Lift spring (0 down .. 1 up) and its velocity. */
  rise: 0,
  riseVel: 0,
  /** Turn away from the piece's own angle, its spin (rad/s), and the swing phase. */
  angle: 0,
  spin: 0,
  phase: 0,
  dragging: false,
  /** Seconds since the last drag (the automatic turn waits after one). */
  sinceDrag: 99,
  zoom: 1,
  overscroll: 0,
  /** Layout version the current framing was computed for (-1: reframe now). */
  framed: -1,
  returnFocus: null as HTMLElement | null,
  hover: null as PieceEntry | null,
  hoverLift: 0,
  reduced: false,
  /** The canvas (cursor and touch-action follow inspect mode). */
  el: null as HTMLElement | null,
};

/** Cursor and touch handling on the canvas: a grab hand and no page panning while inspecting. */
function canvasStyle(): void {
  const el = ins.el;
  if (!el) return;
  const cursor = ins.active ? (ins.dragging ? 'grabbing' : 'grab') : ins.hover ? 'pointer' : '';
  if (el.style.cursor !== cursor) el.style.cursor = cursor;
  const touch = ins.active ? 'none' : '';
  if (el.style.touchAction !== touch) el.style.touchAction = touch;
}

const scratch = {
  o: new Object3D(),
  v: new Vector3(),
  pivot: new Vector3(),
};

/** Puts a piece at its own pose plus a slide (x, z), a lift and a turn. */
function pose(e: PieceEntry, ox: number, lift: number, oz: number, angle: number): void {
  const { pick, object } = e;
  if (pick.kind === 'hero') {
    // The hero root sits at the origin: turn it about the table's centre (world).
    const pv = scratch.pivot.set(
      GRAIN_SURFACE[0] + pick.p[0],
      GRAIN_SURFACE[1] + pick.p[1],
      GRAIN_SURFACE[2] + pick.p[2],
    );
    scratch.v.copy(pv).applyAxisAngle(Y, angle);
    object.position.copy(pv).sub(scratch.v);
    object.position.x += ox;
    object.position.y += lift;
    object.position.z += oz;
    object.rotation.y = angle;
    return;
  }
  if (object instanceof InstancedMesh && pick.instance !== undefined) {
    const o = scratch.o;
    o.position.set(pick.p[0] + ox, pick.p[1] + lift, pick.p[2] + oz);
    o.rotation.set(0, pick.rotY + angle, 0);
    o.updateMatrix();
    object.setMatrixAt(pick.instance, o.matrix);
    object.instanceMatrix.needsUpdate = true;
    return;
  }
  object.position.set(pick.p[0] + ox, pick.p[1] + lift, pick.p[2] + oz);
  object.rotation.y = pick.rotY + angle;
}

const restPose = (e: PieceEntry) => pose(e, 0, 0, 0, 0);

/** The picks of a room, in keyboard order. */
const ROOM_PICKS: Pickable[][] = ROOMS.map((r) => pickables(r));

/** The hero table's root registers itself after the first room can mount, so pick it up here
 *  when it is not in the registry yet. */
function ensureHero(room: number): void {
  const hero = ROOM_PICKS[room]?.find((p) => p.kind === 'hero');
  const root = worlds.hero.root;
  if (hero && root && !pieceRegistry.has(hero.key)) registerPiece(hero, root);
}

/** The entry to open for a slug in a room: the piece, or for chairs the one nearest the view. */
function entryForSlug(slug: string, room: number): PieceEntry | null {
  const plan = ROOMS[room];
  if (!plan) return null;
  ensureHero(room);
  let best: PieceEntry | null = null;
  let bestD = Infinity;
  for (const pick of ROOM_PICKS[room] ?? []) {
    if (pick.slug !== slug) continue;
    const e = pieceRegistry.get(pick.key);
    if (!e) continue;
    const d = Math.hypot(pick.p[0] - plan.view.position[0], pick.p[2] - plan.view.position[2]);
    if (d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

function setUrlPiece(slug: string | null): void {
  const url = new URL(window.location.href);
  if (slug) url.searchParams.set(PIECE_PARAM, slug);
  else url.searchParams.delete(PIECE_PARAM);
  window.history.replaceState(window.history.state, '', url);
}

/** Recomputes the camera view for the lifted piece (on open, resize, zoom). */
function frame(): void {
  const e = ins.entry;
  const st = ins.stage;
  if (!e || !st) return;
  const room = ROOMS[e.pick.room];
  if (!room) return;
  const card = inspectLayout.card ?? predictedCard(window.innerWidth, window.innerHeight);
  const centre: [number, number, number] = [
    st.p[0],
    st.p[1] + e.pick.height / 2 + INSPECT.lift.height,
    st.p[2],
  ];
  const view = frameInspect(centre, turnRadius(e.pick), room, card, ins.zoom);
  const s = storyState.inspect;
  s.position.set(
    view.position[0] + GRAIN_SURFACE[0],
    view.position[1] + GRAIN_SURFACE[1],
    view.position[2] + GRAIN_SURFACE[2],
  );
  s.lookAt.set(
    view.lookAt[0] + GRAIN_SURFACE[0],
    view.lookAt[1] + GRAIN_SURFACE[1],
    view.lookAt[2] + GRAIN_SURFACE[2],
  );
  s.fov = view.fov;
  s.focus.set(
    centre[0] + GRAIN_SURFACE[0],
    centre[1] + GRAIN_SURFACE[1],
    centre[2] + GRAIN_SURFACE[2],
  );
  s.top = e.pick.height / 2;
  ins.framed = inspectLayout.version;
}

function open(e: PieceEntry, returnFocus: HTMLElement | null): void {
  if (ins.entry && ins.entry !== e) settleNow();
  if (ins.hover && ins.hover !== e) restPose(ins.hover);
  ins.hover = null;
  ins.hoverLift = 0;
  const room = ROOMS[e.pick.room];
  if (!room) return;
  const all = ROOM_PICKS[e.pick.room] ?? [];
  ins.entry = e;
  ins.stage = stageFor(e.pick, room, all);
  ins.chairs =
    e.pick.kind === 'hero'
      ? all
          .filter((p) => p.kind === 'chair')
          .map((p) => pieceRegistry.get(p.key))
          .filter((x): x is PieceEntry => !!x)
      : [];
  ins.active = true;
  ins.angle = 0;
  ins.spin = 0;
  ins.phase = 0;
  ins.zoom = 1;
  ins.overscroll = 0;
  ins.sinceDrag = 99;
  ins.returnFocus = returnFocus;
  frame();
  if (ins.reduced) storyState.inspect.weight = 1;
  storyControls.pause();
  useAppStore.getState().setSelectedPiece(e.pick.slug);
  setUrlPiece(e.pick.slug);
  canvasStyle();
}

function close(): void {
  if (!ins.active) return;
  ins.active = false;
  ins.dragging = false;
  storyControls.resume();
  useAppStore.getState().setSelectedPiece(null);
  setUrlPiece(null);
  canvasStyle();
  const back = ins.returnFocus;
  ins.returnFocus = null;
  // After the card has gone and the room panel is visible again (hidden elements take no focus).
  requestAnimationFrame(() => {
    if (back?.isConnected) back.focus({ preventScroll: true });
    else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  if (ins.reduced) {
    storyState.inspect.weight = 0;
    settleNow();
  }
}

/** Puts the piece (and any pushed-back chairs) straight back down. */
function settleNow(): void {
  if (ins.entry) restPose(ins.entry);
  ins.chairs.forEach(restPose);
  ins.chairs = [];
  ins.entry = null;
  ins.stage = null;
  ins.rise = 0;
  ins.riseVel = 0;
  ins.angle = 0;
}

/** Raycast hits → the registered piece in the current room nearest the camera. */
const raycaster = new Raycaster();
const ndc = new Vector2();
const hits: Intersection[] = [];

function pickAt(clientX: number, clientY: number, el: HTMLElement, camera: PerspectiveCamera) {
  const room = useAppStore.getState().room;
  ensureHero(room);
  const objects: Object3D[] = [];
  for (const e of pieceRegistry.values())
    if (e.pick.room === room && !objects.includes(e.object)) objects.push(e.object);
  if (!objects.length) return null;
  const r = el.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  hits.length = 0;
  raycaster.intersectObjects(objects, true, hits);
  for (const h of hits) {
    if (h.object instanceof InstancedMesh && h.instanceId !== undefined) {
      for (const e of pieceRegistry.values())
        if (e.object === h.object && e.pick.instance === h.instanceId) return e;
      continue;
    }
    let o: Object3D | null = h.object;
    while (o) {
      for (const e of pieceRegistry.values()) if (e.object === o && e.pick.room === room) return e;
      o = o.parent;
    }
  }
  return null;
}

/** Keys that scroll the page: pressing one while inspecting closes (scrolling ends it). */
const SCROLL_KEYS = new Set(['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End', ' ']);

/**
 * Inspect mode for the showroom: hover a piece (desktop) and it rises a centimetre; tap, click
 * or press Enter on it and the story pauses, the piece lifts on a spring (sliding into open floor
 * if it needs room), turns slowly or swings, the camera eases to a three-quarter view framed
 * beside the card, in the room's own light with a soft rim of light behind it (hover gets the
 * rim too, never an outline). Drag turns it (with inertia), wheel or pinch zooms within limits. Esc, the close button, a tap outside or scrolling put it back down, and
 * the story resumes where it was.
 */
export function Inspector() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;

  useEffect(() => {
    ins.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = gl.domElement;
    ins.el = el;
    const inShowroom = () => useAppStore.getState().chapter === 'showroom';

    registerInspectControls({
      open: (slug, returnFocus) => {
        const e = entryForSlug(slug, useAppStore.getState().room);
        if (e) open(e, returnFocus ?? null);
        else requestInspect(slug, returnFocus ?? null);
      },
      close,
      hover: (slug) => {
        if (ins.active) return;
        const e = slug ? entryForSlug(slug, useAppStore.getState().room) : null;
        if (ins.hover && ins.hover !== e) restPose(ins.hover);
        if (ins.hover !== e) ins.hoverLift = 0;
        ins.hover = e;
      },
    });

    // Pointers: a tap selects (or, while inspecting, a tap off the piece closes); a drag turns
    // the piece; two fingers pinch-zoom. Swipes never select.
    const pointers = new Map<
      number,
      { x: number; y: number; x0: number; y0: number; t: number; t0: number }
    >();
    let pinch = 0;
    let lastHover = 0;
    /** When the page last scrolled, and whether the current touch began during a fling. */
    let lastScroll = -Infinity;
    let duringFling = false;
    const scrolled = (e: Event) => {
      lastScroll = e.timeStamp;
    };
    const down = (e: PointerEvent) => {
      duringFling = e.timeStamp - lastScroll < INSPECT.tap.afterScrollMs;
      pointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        x0: e.clientX,
        y0: e.clientY,
        t: e.timeStamp,
        // Event time, not handling time: a slow frame between down and up is still a tap.
        t0: e.timeStamp,
      });
      if (ins.active) {
        ins.dragging = pointers.size === 1;
        ins.spin = 0;
        if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        }
        canvasStyle();
      }
    };
    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (p && ins.active) {
        const dx = e.clientX - p.x;
        p.x = e.clientX;
        p.y = e.clientY;
        if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
          if (pinch > 0 && d > 0) zoomBy(pinch / d);
          pinch = d;
        } else if (ins.dragging) {
          const sx = Math.abs(e.clientX - p.x0);
          const sy = Math.abs(e.clientY - p.y0);
          if (
            e.pointerType === 'touch' &&
            sy > INSPECT.swipeClose.px &&
            sy > sx * INSPECT.swipeClose.ratio
          ) {
            pointers.clear();
            close();
            return;
          }
          const turn = dx * INSPECT.turn.dragSpeed;
          ins.angle += turn;
          const dt = Math.max(1, e.timeStamp - (p.t || e.timeStamp)) / 1000;
          ins.spin = turn / Math.min(dt, 0.05);
          p.t = e.timeStamp;
          ins.sinceDrag = 0;
        }
        return;
      }
      // Hover (mouse only, never on touch), throttled.
      if (e.pointerType !== 'mouse' || ins.active || !inShowroom()) return;
      if (e.timeStamp - lastHover < INSPECT.hover.throttleMs) return;
      lastHover = e.timeStamp;
      const hit = pickAt(e.clientX, e.clientY, el, camera);
      if (hit !== ins.hover) {
        if (ins.hover) restPose(ins.hover);
        ins.hover = hit;
        ins.hoverLift = 0;
      }
      canvasStyle();
    };
    const up = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = 0;
      if (ins.active) {
        ins.dragging = false;
        canvasStyle();
      }
      if (!p || e.type === 'pointercancel') return;
      const moved = Math.hypot(e.clientX - p.x0, e.clientY - p.y0);
      const tap = moved < INSPECT.tap.slop && e.timeStamp - p.t0 < INSPECT.tap.maxMs;
      if (!tap && ins.active) return;
      if (!tap || !inShowroom()) return;
      if (duringFling && !ins.active) return;
      const hit = pickAt(e.clientX, e.clientY, el, camera);
      if (hit && hit !== ins.entry) open(hit, null);
      else if (!hit && ins.active) close();
    };
    const zoomBy = (f: number) => {
      const c = INSPECT.camera;
      const next = ins.zoom * f;
      if (next > c.zoomMax) {
        ins.overscroll += (next - c.zoomMax) / c.wheelSpeed;
        ins.zoom = c.zoomMax;
        if (ins.overscroll > c.closeOverscroll) close();
      } else {
        ins.overscroll = 0;
        ins.zoom = Math.max(c.zoomMin, next);
      }
      ins.framed = -1;
    };
    const wheel = (e: WheelEvent) => {
      if (!ins.active) return;
      e.preventDefault();
      const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomBy(Math.exp(px * INSPECT.camera.wheelSpeed));
    };
    const key = (e: KeyboardEvent) => {
      if (!ins.active) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      const t = e.target as HTMLElement | null;
      const typing = t?.closest('button, a, input, select, textarea');
      if (SCROLL_KEYS.has(e.key) && !(e.key === ' ' && typing)) close();
    };

    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', scrolled, { passive: true });

    const debug = new URLSearchParams(window.location.search).has('debug') || navigator.webdriver;
    if (debug)
      (window as unknown as { __inspect?: unknown }).__inspect = {
        state: ins,
        open: (slug: string) => {
          const e = entryForSlug(slug, useAppStore.getState().room);
          if (e) open(e, null);
          return !!e;
        },
        close,
        /** Tests: the piece under a screen point (CSS px), or null. */
        hitAt: (x: number, y: number) => pickAt(x, y, el, camera)?.pick.key ?? null,
        /** Tests: the current room and the registered piece keys. */
        info: () => ({ room: useAppStore.getState().room, keys: [...pieceRegistry.keys()] }),
        /** Tests: skip the lift and the camera blend (software rendering is slow). */
        settle: () => {
          if (!ins.active) return;
          ins.rise = 1;
          ins.riseVel = 0;
          frame();
          storyState.inspect.weight = 1;
          storyState.snapCamera = true;
        },
        /** Screen rectangle (CSS px) of the lifted piece's turning sphere. */
        pieceRect: () => {
          const s = storyState.inspect;
          const e = ins.entry;
          if (!e) return null;
          const r = turnRadius(e.pick);
          const c = scratch.v.copy(s.focus).project(camera);
          const rect = gl.domElement.getBoundingClientRect();
          const dist = camera.position.distanceTo(s.focus);
          const tanV = Math.tan((camera.fov * Math.PI) / 360);
          const ry =
            (r / Math.sqrt(Math.max(1e-6, dist * dist - r * r)) / tanV) * (rect.height / 2);
          const x = rect.left + ((c.x + 1) / 2) * rect.width;
          const y = rect.top + ((1 - c.y) / 2) * rect.height;
          return { x0: x - ry, y0: y - ry, x1: x + ry, y1: y + ry };
        },
        /** Screen position (CSS px) of a piece's centre, to click or tap it in tests. */
        screenOf: (slug: string) => {
          const e = entryForSlug(slug, useAppStore.getState().room);
          if (!e) return null;
          const p = e.pick;
          const v = scratch.v
            .set(p.p[0], p.p[1] + p.height * 0.6, p.p[2])
            .add(scratch.pivot.set(...GRAIN_SURFACE))
            .project(camera);
          const rect = gl.domElement.getBoundingClientRect();
          return {
            x: rect.left + ((v.x + 1) / 2) * rect.width,
            y: rect.top + ((1 - v.y) / 2) * rect.height,
          };
        },
      };

    return () => {
      registerInspectControls(null);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scrolled);
      if (ins.active) close();
      settleNow();
      if (ins.hover) restPose(ins.hover);
      ins.hover = null;
      canvasStyle();
      ins.el = null;
      el.style.cursor = '';
      el.style.touchAction = '';
      storyState.inspect.weight = 0;
    };
  }, [gl, camera]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20);
    const s = storyState.inspect;

    // A deep link (or a button pressed before the room mounted) waits for its piece, and keeps
    // the button to give focus back to.
    if (inspectRequest.pending && storyState.ready) {
      const e = entryForSlug(inspectRequest.pending, useAppStore.getState().room);
      if (e) {
        const back = inspectRequest.returnFocus;
        inspectRequest.pending = inspectRequest.returnFocus = null;
        open(e, back);
      }
    }

    // Hover rise.
    if (ins.hover && !ins.active) {
      easing.damp(ins, 'hoverLift', INSPECT.hover.lift, INSPECT.hover.smooth, dt);
      pose(ins.hover, 0, ins.hoverLift, 0, 0);
    }

    // Soft rim light on the hovered piece, softer while one is lifted (ShowroomLight draws it).
    const R = INSPECT.rim;
    const rimOn = ins.active && ins.entry ? R.inspect : ins.hover ? R.hover : 0;
    if (ins.active && ins.entry) {
      s.rimAt.copy(s.focus);
      s.rimTop = s.top;
    } else if (ins.hover) {
      const h = ins.hover.pick;
      s.rimAt.set(
        h.p[0] + GRAIN_SURFACE[0],
        h.p[1] + h.height / 2 + ins.hoverLift + GRAIN_SURFACE[1],
        h.p[2] + GRAIN_SURFACE[2],
      );
      s.rimTop = h.height / 2;
    }
    easing.damp(s, 'rim', rimOn, R.smooth, dt);

    const e = ins.entry;
    if (!e) {
      if (s.weight !== 0) s.weight = 0;
      return;
    }
    if (ins.active && ins.framed !== inspectLayout.version) frame();

    // Camera blend and the lift spring.
    if (!ins.reduced) easing.damp(s, 'weight', ins.active ? 1 : 0, INSPECT.camera.blend, dt);
    const L = INSPECT.lift;
    const target = ins.active ? 1 : 0;
    if (ins.reduced) {
      ins.rise = target;
      ins.riseVel = 0;
    } else {
      ins.riseVel += (L.stiffness * (target - ins.rise) - L.damping * ins.riseVel) * dt;
      ins.rise += ins.riseVel * dt;
    }

    // Turn: a slow full turn, or a swing for pieces without room; drag adds spin with inertia.
    const stage = ins.stage!;
    const T = INSPECT.turn;
    const full = turnsFully(e.pick, stage);
    const limit = full ? Infinity : swingOf(e.pick, stage);
    if (ins.active) {
      ins.sinceDrag += dt;
      if (!ins.dragging) {
        ins.angle += ins.spin * dt;
        ins.spin *= Math.exp(-dt / T.inertia);
        if (!ins.reduced && ins.sinceDrag > T.resumeAfter) {
          if (full) ins.angle += T.rate * dt;
          else {
            const w = (2 * Math.PI) / T.swingPeriod;
            ins.phase += w * dt;
            ins.angle += limit * w * Math.cos(ins.phase) * dt;
          }
        }
      }
      if (!full) {
        if (Math.abs(ins.angle) > limit) ins.spin = 0;
        ins.angle = Math.max(-limit, Math.min(limit, ins.angle));
      }
    } else {
      // Settle back to the piece's own angle (the nearest full turn of it).
      const home = full ? Math.round(ins.angle / (2 * Math.PI)) * 2 * Math.PI : 0;
      easing.damp(ins, 'angle', home, T.settleSmooth, dt);
    }

    const up = Math.max(0, ins.rise);
    const slide = Math.min(1, up);
    pose(e, stage.offset[0] * slide, L.height * ins.rise, stage.offset[1] * slide, ins.angle);
    for (const c of ins.chairs) {
      const [dx, dz] = chairPull(c.pick, e.pick);
      pose(c, dx * slide, 0, dz * slide, 0);
    }

    // Fully back down: hand the camera back to the story.
    if (
      !ins.active &&
      s.weight < 0.002 &&
      Math.abs(ins.rise) < 0.002 &&
      Math.abs(ins.riseVel) < 0.01
    ) {
      s.weight = 0;
      settleNow();
    }
  });

  return null;
}
