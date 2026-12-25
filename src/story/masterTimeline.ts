/**
 * The master timeline. Duration 1 = the whole story, so timeline time IS progress. Every tween uses
 * ease "none" and explicit from/to values, which makes every value a pure function of progress:
 * scrubbing backwards reverses exactly. ScrollTrigger scrubs it from the scroll position.
 */
import { gsap } from 'gsap';
import { storyState } from './storyState';
import { BEATS, GRAIN_TIMING, type BeatId, type Range } from './timeline';

export function buildMasterTimeline(): gsap.core.Timeline {
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });

  // Beats: storyState.beats[name] 0 -> 1 over each range.
  for (const id of Object.keys(BEATS) as BeatId[]) {
    const { start, end } = BEATS[id];
    tl.fromTo(
      storyState.beats,
      { [id]: 0 },
      { [id]: 1, duration: end - start, immediateRender: false },
      start,
    );
  }

  // Grain dive values: 0 -> 1 over their range; dof and macroLight rise and then fall back.
  const gs = storyState.scenes.grain;
  const ramp = (key: keyof typeof gs, r: Range, from: number, to: number) =>
    tl.fromTo(
      gs,
      { [key]: from },
      { [key]: to, duration: r.end - r.start, immediateRender: false },
      r.start,
    );
  const g = GRAIN_TIMING;
  ramp('fell', g.fell, 0, 1);
  ramp('dof', g.dofIn, 0, 1);
  ramp('dof', g.dofOut, 1, 0);
  ramp('slice', g.slice, 0, 1);
  ramp('drift', g.drift, 0, 1);
  ramp('forestDim', g.forestDim, 0, 1);
  ramp('macroLight', g.macroIn, 0, 1);
  ramp('macroLight', g.macroOut, 1, 0);
  ramp('warmth', g.warmth, 0, 1);
  ramp('workshopLight', g.workshopLight, 0, 1);
  ramp('dof', g.oilDofIn, 0, 1);
  ramp('dof', g.oilDofOut, 1, 0);

  // Per-scene values. Explode rises on "explode" and falls back on "lockJoints".
  const ws = storyState.scenes.workshop;
  tl.fromTo(
    ws,
    { saw: 0 },
    { saw: 1, duration: BEATS.saw.end - BEATS.saw.start, immediateRender: false },
    BEATS.saw.start,
  );
  tl.fromTo(
    ws,
    { explode: 0 },
    { explode: 1, duration: BEATS.explode.end - BEATS.explode.start, immediateRender: false },
    BEATS.explode.start,
  );
  tl.fromTo(
    ws,
    { explode: 1 },
    { explode: 0, duration: BEATS.lockJoints.end - BEATS.lockJoints.start, immediateRender: false },
    BEATS.lockJoints.start,
  );
  tl.fromTo(
    ws,
    { oil: 0 },
    { oil: 1, duration: BEATS.oilPass.end - BEATS.oilPass.start, immediateRender: false },
    BEATS.oilPass.start,
  );
  tl.fromTo(
    storyState.scenes.showroom,
    { walk: 0 },
    { walk: 1, duration: BEATS.roomWalk.end - BEATS.roomWalk.start, immediateRender: false },
    BEATS.roomWalk.start,
  );
  tl.fromTo(
    storyState.scenes.city,
    { rise: 0 },
    { rise: 1, duration: BEATS.riseToCity.end - BEATS.riseToCity.start, immediateRender: false },
    BEATS.riseToCity.start,
  );

  // Pin total duration to exactly 1 so time === progress.
  tl.set({}, {}, 1);
  return tl;
}
