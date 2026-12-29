/**
 * Scroll engine: Lenis smooth scroll + GSAP ScrollTrigger on ONE RAF loop (gsap.ticker).
 * Scroll position -> progress 0..1 -> master timeline -> storyState. Also drives the overlay DOM
 * (progress fill, story lines, active chapter) without React re-rendering.
 */
import { gsap } from 'gsap';
import { storyProgress } from '@/store/storyProgress';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { useAppStore } from '@/store/useAppStore';
import {
  chapterIndexAt,
  chapterIndexOf,
  chapterProgress,
  storyLineOpacity,
  trapezoidWeight,
} from './chapters';
import {
  nearestStop,
  roomCoordinate,
  WALK_STOPS,
  holdHalfWidth,
  walkSnapTarget,
} from '@/scenes/showroom/walk';
import { roomOfPiece } from '@/scenes/showroom/layout';
import { inspectRequest, PIECE_PARAM } from '@/store/inspect';
import { registerStoryControls } from './controls';
import { buildMasterTimeline } from './masterTimeline';
import { markOrbitHintSeen, orbitHintSeen } from './orbitHint';
import { storyState } from './storyState';
import {
  CAMERA_OVERRIDES,
  CHAPTERS,
  CONTINUE,
  OPENING,
  ROOM_WALK,
  SCROLL,
  STORY_LINES,
  type ChapterId,
  type StoryLineId,
  UI_TONE_LIGHT,
} from './timeline';

/** DOM hooks rendered by src/ui (data attributes, so the overlay needs no engine imports). */
export /** The orbit hint shows once the orbit override is at least this blended in. */
const ORBIT_HINT_WEIGHT = 0.5;

const DOM = {
  spacer: '[data-story-spacer]',
  progressFill: '[data-progress-fill]',
  chapterLabel: '[data-chapter-label]',
  storyLine: '[data-story-line]',
  orbitHint: '[data-orbit-hint]',
  rooms: '[data-rooms]',
  roomsStrip: '[data-rooms-strip]',
  roomPanel: '[data-room-panel]',
  veil: '[data-story-veil]',
  continueButton: '[data-continue]',
  opening: '[data-story-opening]',
  root: 'html',
} as const;

interface Engine {
  destroy: () => void;
}

export function startScrollEngine(options: {
  reducedMotion: boolean;
  exposeDebug: boolean;
}): Engine {
  gsap.registerPlugin(ScrollTrigger);
  // Mobile URL bar show/hide must not trigger a refresh (would make the camera jump).
  ScrollTrigger.config({ ignoreMobileResize: true });

  const spacer = document.querySelector<HTMLElement>(DOM.spacer);
  if (!spacer) throw new Error('Story spacer not found');

  const lenis = new Lenis({
    autoRaf: false,
    lerp: options.reducedMotion ? 1 : SCROLL.lerp,
    smoothWheel: !options.reducedMotion,
    wheelMultiplier: SCROLL.wheelMultiplier,
    touchMultiplier: SCROLL.touchMultiplier,
  });

  // One RAF loop: gsap.ticker drives Lenis; Lenis scroll events update ScrollTrigger.
  const onTick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(onTick);
  gsap.ticker.lagSmoothing(0);
  lenis.on('scroll', ScrollTrigger.update);

  const master = buildMasterTimeline();
  const trigger = ScrollTrigger.create({
    trigger: spacer,
    start: 'top top',
    end: 'bottom bottom',
    animation: master,
    scrub: true,
    onUpdate: (self) => {
      storyState.progress = storyProgress.value = self.progress;
    },
  });

  /** Inspect mode holds the story at exactly this progress: no snapping, and nothing (a
   *  resize, the browser keeping a focused element in view) may move it. */
  let paused = false;
  let pausedProgress = 0;

  // Keep the story position through resizes: remember progress before a refresh, restore after.
  let progressBeforeRefresh = 0;
  const onRefreshInit = () => {
    progressBeforeRefresh = paused ? pausedProgress : storyState.progress;
  };
  const onRefresh = () => {
    if (!storyState.ready) return;
    const y = trigger.start + progressBeforeRefresh * (trigger.end - trigger.start);
    // Lenis re-measures the page on a debounce; until it has, its scroll limit is the old page's
    // and would clamp the restore (a big resize then lost the story position).
    lenis.resize();
    lenis.scrollTo(y, { immediate: true, force: true });
    trigger.update();
    master.progress(trigger.progress);
    storyState.progress = storyProgress.value = trigger.progress;
  };
  ScrollTrigger.addEventListener('refreshInit', onRefreshInit);
  ScrollTrigger.addEventListener('refresh', onRefresh);
  const onOrientation = () => ScrollTrigger.refresh();
  window.addEventListener('orientationchange', onOrientation);

  // Overlay DOM, queried once.
  const fill = document.querySelector<HTMLElement>(DOM.progressFill);
  const labels = [...document.querySelectorAll<HTMLElement>(DOM.chapterLabel)];
  const lines = [...document.querySelectorAll<HTMLElement>(DOM.storyLine)].map((el) => ({
    el,
    range: STORY_LINES[el.dataset.storyLine as StoryLineId],
    last: -1,
  }));
  const veil = document.querySelector<HTMLElement>(DOM.veil);
  const opening = { el: document.querySelector<HTMLElement>(DOM.opening), last: 1 };
  const hint = document.querySelector<HTMLElement>(DOM.orbitHint);
  const orbitDef = CAMERA_OVERRIDES.find((o) => o.kind === 'orbit');
  let hintVisible = false;
  let hintWasShown = false;
  const root = document.documentElement;
  const skipIndex = chapterIndexOf('showroom');
  let lastChapter = -1;
  let lightTone = false;
  // Showroom walk overlay: one panel per room, slid sideways with the walk.
  const rooms = document.querySelector<HTMLElement>(DOM.rooms);
  const strip = document.querySelector<HTMLElement>(DOM.roomsStrip);
  const panels = [...document.querySelectorAll<HTMLElement>(DOM.roomPanel)].map((el) => ({
    el,
    last: -1,
  }));
  let roomsVisible = false;
  let lastCoord = -1;
  let lastRoom = -1;
  let currentPanel = -1;
  let lastFill = -1;

  /** Showroom walk: which rooms are mounted (React re-renders only when that changes), and the
   *  overlay strip slid sideways with the walk, each room's panel faded in at its stop. */
  const updateRooms = (p: number) => {
    const coord = roomCoordinate(p);
    const room = Math.round(coord);
    if (room !== lastRoom) {
      lastRoom = room;
      useAppStore.getState().setRoom(room);
    }
    if (!rooms || !strip) return;
    const shown = storyLineOpacity(p, ROOM_WALK.overlay);
    const visible = shown > 0;
    if (visible !== roomsVisible) {
      roomsVisible = visible;
      rooms.toggleAttribute('data-visible', visible);
    }
    if (!visible) return;
    if (Math.abs(coord - lastCoord) > 1e-4) {
      strip.style.transform = `translate3d(${(-coord * 100).toFixed(3)}vw, 0, 0)`;
      lastCoord = coord;
    }
    panels.forEach((panel, i) => {
      const o = shown * Math.min(Math.max(1 - Math.abs(coord - i) * 2.5, 0), 1);
      if (Math.abs(o - panel.last) > 1e-3) {
        panel.el.style.opacity = String(o);
        panel.last = o;
      }
    });
    const current = shown > 0.5 && Math.abs(coord - room) < 0.2 ? room : -1;
    if (current !== currentPanel) {
      currentPanel = current;
      panels.forEach((panel, i) => {
        panel.el.toggleAttribute('data-current', i === current);
        panel.el.inert = i !== current;
      });
    }
  };

  const updateDerived = () => {
    const p = storyState.progress;
    const ci = chapterIndexAt(p);
    const chapter = CHAPTERS[ci]!;
    storyState.chapterIndex = ci;
    storyState.chapterId = chapter.id;
    storyState.chapterProgress = chapterProgress(p, chapter);
    for (const o of CAMERA_OVERRIDES)
      storyState.overrides[o.id] = trapezoidWeight(p, o.start, o.end, o.blend);

    if (fill && Math.abs(p - lastFill) > 1e-5) {
      fill.style.transform = `scaleX(${p})`;
      lastFill = p;
    }
    for (const line of lines) {
      if (!line.range) continue;
      const o = storyLineOpacity(p, line.range);
      if (Math.abs(o - line.last) > 1e-3) {
        line.el.style.opacity = String(o);
        line.el.style.visibility = o > 0 ? 'visible' : 'hidden';
        line.last = o;
      }
    }
    if (opening.el) {
      const o = storyLineOpacity(p, OPENING, OPENING.end);
      if (Math.abs(o - opening.last) > 1e-3) {
        opening.el.style.opacity = String(o);
        opening.el.style.visibility = o > 0 ? 'visible' : 'hidden';
        opening.last = o;
      }
    }
    if (hint && orbitDef) {
      const w = storyState.overrides[orbitDef.id] ?? 0;
      // Once shown, scrolling on past the hold counts as seen.
      if (hintWasShown && p > orbitDef.end) markOrbitHintSeen();
      const show = w >= ORBIT_HINT_WEIGHT && !orbitHintSeen();
      if (show) hintWasShown = true;
      if (show !== hintVisible) {
        hint.toggleAttribute('data-visible', show);
        hintVisible = show;
      }
    }
    updateRooms(p);
    const light = p >= UI_TONE_LIGHT.start && p < UI_TONE_LIGHT.end;
    if (light !== lightTone) {
      lightTone = light;
      if (light) root.dataset.tone = 'light';
      else delete root.dataset.tone;
    }
    if (ci !== lastChapter) {
      lastChapter = ci;
      labels.forEach((el) =>
        el.toggleAttribute('data-active', el.dataset.chapterLabel === chapter.id),
      );
      root.toggleAttribute('data-past-skip', ci >= skipIndex);
      useAppStore.getState().setChapter(chapter.id); // React re-renders only at chapter changes.
    }
  };
  gsap.ticker.add(updateDerived);

  // Soft snap: when the visitor stops scrolling inside the showroom walk, glide to the nearest
  // room's stop (its best view). Any new input cancels it; never under reduced motion.
  const snap = ROOM_WALK.snap;
  const lastHold = (WALK_STOPS.at(-1) ?? ROOM_WALK.lastStop) + holdHalfWidth(WALK_STOPS.length);
  let lastInput = performance.now();
  let snapUntil = 0;
  /** Tests and the debug panel can turn the snap off to hold any progress value. */
  let snapEnabled = true;
  const markInput = () => {
    lastInput = performance.now();
    snapUntil = 0;
  };
  const offVirtual = lenis.on('virtual-scroll', markInput);
  const onNativeInput = () => {
    if (performance.now() > snapUntil) lastInput = performance.now();
  };
  const offScroll = lenis.on('scroll', onNativeInput);
  /** The room stop the walk last came to rest at (paging starts from it), null outside it. */
  let restedAt: number | null = null;
  /** Progress on the last tick: a jump (a chapter click, a deep link) is not a swipe. */
  let lastTickProgress = storyState.progress;
  const roomGap = WALK_STOPS.length > 1 ? WALK_STOPS[1]! - WALK_STOPS[0]! : 1;
  const inWalk = (p: number) => p >= ROOM_WALK.overlay.start && p <= lastHold;
  /** Where the engine would come to rest from progress p (a stop inside the walk). */
  const restingProgress = (p: number) => {
    if (!inWalk(p)) return p;
    return walkSnapTarget(p, restedAt) ?? p;
  };
  const updateSnap = () => {
    if (paused && Math.abs(storyState.progress - pausedProgress) > 1e-5) {
      lenis.scrollTo(progressToY(pausedProgress), { immediate: true, force: true });
      return;
    }
    if (!snapEnabled || paused || options.reducedMotion || !storyState.ready) {
      lastTickProgress = storyState.progress;
      return;
    }
    const now = performance.now();
    const moving =
      now < snapUntil ||
      now - lastInput < snap.idleMs ||
      lenis.isTouching ||
      lenis.isScrolling === 'smooth';
    if (moving) {
      if (Math.abs(storyState.progress - lastTickProgress) > snap.jumpShare * roomGap)
        restedAt = null;
      lastTickProgress = storyState.progress;
      return;
    }
    const p = storyState.progress;
    // More than half a room in one frame is a jump, not a swipe: it settles on the nearest room.
    if (!inWalk(p) || Math.abs(p - lastTickProgress) > ROOM_WALK.snap.jumpShare * roomGap)
      restedAt = null;
    lastTickProgress = p;
    const target = restingProgress(p);
    const gap = Math.abs(target - p);
    if (gap <= snap.epsilon) {
      // Resting on a stop starts paging from it; let go past the end, it stays (no pull back).
      if (WALK_STOPS.includes(target)) restedAt = target;
      return;
    }
    const duration = Math.min(snap.maxSeconds, (gap / 0.01) * snap.secondsPerHundredth);
    snapUntil = now + duration * 1000 + 150;
    lenis.scrollTo(progressToY(target), {
      duration,
      easing: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
      onComplete: () => {
        snapUntil = 0;
        lastInput = performance.now();
        restedAt = target;
      },
    });
  };
  gsap.ticker.add(updateSnap);

  // Initial state from the real scroll position (reload mid-page lands here), then snap the camera.
  ScrollTrigger.refresh();
  storyState.progress = storyProgress.value = trigger.progress;
  master.progress(trigger.progress);
  updateDerived();
  storyState.snapCamera = true;
  storyState.ready = true;
  useAppStore.getState().setStoryReady(true);

  const progressToY = (p: number) => trigger.start + p * (trigger.end - trigger.start);
  let veilBusy = false;
  const veilJump = (y: number) => {
    if (veilBusy) return;
    if (!veil || options.reducedMotion) {
      lenis.scrollTo(y, { immediate: true, force: true });
      storyState.snapCamera = true;
      return;
    }
    veilBusy = true;
    veil.dataset.on = 'true';
    window.setTimeout(() => {
      lenis.scrollTo(y, { immediate: true, force: true });
      storyState.snapCamera = true;
      requestAnimationFrame(() => {
        veil.dataset.on = 'false';
        veilBusy = false;
      });
    }, SCROLL.veilFadeMs);
  };

  // "Continue": the next rest point ahead (beats and room stops), hidden after the last one.
  const continueStops = [...CONTINUE.stops, ...WALK_STOPS].sort((a, b) => a - b);
  const lastContinue = continueStops.at(-1) ?? 1;
  const continueButton = document.querySelector<HTMLElement>(DOM.continueButton);
  let continueDone: boolean | null = null;
  const updateContinue = () => {
    const done = storyState.progress >= lastContinue - CONTINUE.epsilon;
    if (done !== continueDone && continueButton) {
      continueDone = done;
      continueButton.toggleAttribute('data-done', done);
    }
  };
  gsap.ticker.add(updateContinue);
  /** Where a glide started by "Continue" is heading (null when none is in flight). */
  let continueTarget: number | null = null;
  const next = () => {
    if (paused) return;
    // From where a glide in flight is heading, so quick taps step on stop by stop.
    const from = Math.max(storyState.progress, continueTarget ?? 0);
    const target = continueStops.find((s) => s > from + CONTINUE.epsilon);
    if (target === undefined) return;
    const gap = target - storyState.progress;
    const duration = Math.min(
      CONTINUE.maxSeconds,
      Math.max(CONTINUE.minSeconds, (gap / 0.1) * CONTINUE.secondsPerTenth),
    );
    continueTarget = target;
    markInput();
    snapUntil = performance.now() + duration * 1000 + 150;
    lenis.scrollTo(progressToY(target), {
      duration: options.reducedMotion ? 0 : duration,
      immediate: options.reducedMotion,
      easing: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
      onComplete: () => {
        continueTarget = null;
        snapUntil = 0;
        lastInput = performance.now();
        if (WALK_STOPS.includes(target)) restedAt = target;
      },
    });
    if (options.reducedMotion) {
      continueTarget = null;
      storyState.snapCamera = true;
    }
  };

  registerStoryControls({
    next,
    goToChapter: (id: ChapterId) => {
      const index = chapterIndexOf(id);
      const chapter = CHAPTERS[index];
      if (!chapter) return;
      const y = progressToY(chapter.start);
      if (Math.abs(index - storyState.chapterIndex) <= 1) {
        lenis.scrollTo(y, { duration: SCROLL.chapterScrollDuration });
      } else {
        veilJump(y);
      }
    },
    jumpTo: (p) => {
      lenis.scrollTo(progressToY(p), { immediate: true, force: true });
    },
    pause: () => {
      paused = true;
      pausedProgress = storyState.progress;
      lenis.stop();
    },
    resume: () => {
      paused = false;
      lenis.start();
      markInput();
    },
  });

  // Deep link /?piece=slug: straight to that piece's room, where the Inspector lifts it.
  const deepPiece = new URLSearchParams(window.location.search).get(PIECE_PARAM);
  const deepRoom = deepPiece ? roomOfPiece(deepPiece) : -1;
  const deepStop = WALK_STOPS[deepRoom];
  if (deepPiece && deepStop !== undefined) {
    lenis.scrollTo(progressToY(deepStop), { immediate: true, force: true });
    storyState.snapCamera = true;
    inspectRequest.pending = deepPiece;
  }

  if (options.exposeDebug) {
    (window as unknown as { __story?: unknown }).__story = {
      state: storyState,
      lenis,
      trigger,
      /** Where a jump to p comes to rest (the nearest room stop inside the walk). */
      restingProgress: (p: number) => (inWalk(p) ? nearestStop(p) : p),
      /** Progress of each showroom room's stop. */
      stops: WALK_STOPS,
      setSnap: (on: boolean) => {
        snapEnabled = on;
      },
    };
  }

  return {
    destroy: () => {
      registerStoryControls(null);
      gsap.ticker.remove(onTick);
      gsap.ticker.remove(updateDerived);
      gsap.ticker.remove(updateSnap);
      gsap.ticker.remove(updateContinue);
      offVirtual();
      offScroll();
      ScrollTrigger.removeEventListener('refreshInit', onRefreshInit);
      ScrollTrigger.removeEventListener('refresh', onRefresh);
      window.removeEventListener('orientationchange', onOrientation);
      trigger.kill();
      master.kill();
      lenis.destroy();
      storyState.ready = false;
      useAppStore.getState().setStoryReady(false);
    },
  };
}
