'use client';

import { useFrame } from '@react-three/fiber';
import { useCallback, useRef } from 'react';
import { storyState } from '@/story/storyState';
import { debugStats } from '@/three/debugStats';
import { Sawdust, type SawdustEmitter } from '@/three/particles/Sawdust';
import { WORKSHOP } from './config';
import { BENCH_TOP_Y, FLOOR_Y, PLANK_REST_TOP_Y, CUT_Z } from './layout';
import { sawX } from './motion';

const sd = WORKSHOP.sawdust;
const { plank, bench, saw } = WORKSHOP;

interface DriverState {
  emitter: SawdustEmitter | null;
  /** Saw beat last frame; NaN until the first frame, so loading mid-cut throws nothing. */
  lastBeat: number;
  /** Fractional particles carried to the next frame. */
  carry: number;
}

/**
 * Emits sawdust only while the saw beat moves forward: the amount is proportional to how far it
 * moved this frame, so it follows scroll speed and stops the instant scrolling stops. Scrolling
 * back throws nothing; particles already in the air keep falling.
 */
function drive(s: DriverState, time: number): void {
  const beat = storyState.beats.saw;
  const delta = beat - s.lastBeat;
  s.lastBeat = beat;
  if (!s.emitter || !(delta > 0) || delta > sd.jumpBeat || beat <= 0 || beat >= 1) {
    s.carry = 0;
    return;
  }
  // Only while the teeth are in the wood: the blade parks off the board at both ends.
  const half = plank.size[0] / 2;
  const reach = saw.blade.radius * sd.behind;
  const bx = sawX(beat);
  if (bx - reach > half || bx + reach < -half) {
    s.carry = 0;
    return;
  }
  const want = delta * sd.rate + s.carry;
  const n = Math.min(Math.floor(want), sd.maxPerFrame);
  s.carry = n === sd.maxPerFrame ? 0 : want - n;
  const x = Math.min(bx + reach, half);
  // Thrown back along the finished cut (+x), the way the blade came from.
  s.emitter.emit(n, x, PLANK_REST_TOP_Y + sd.lift, CUT_Z, 1, time);
  debugStats.sawdustEmitted += n;
}

export function SawdustDriver({ count }: { count: number }) {
  const state = useRef<DriverState>({ emitter: null, lastBeat: Number.NaN, carry: 0 });
  const onReady = useCallback(
    (emitter: SawdustEmitter | null) => {
      state.current.emitter = emitter;
      debugStats.sawdustPool = emitter ? count : 0;
    },
    [count],
  );
  useFrame(({ clock }) => drive(state.current, clock.elapsedTime));
  return (
    <Sawdust
      onReady={onReady}
      count={count}
      size={sd.size}
      colour={sd.colour}
      speed={sd.speed}
      spread={sd.spread}
      gravity={sd.gravity}
      drag={sd.drag}
      life={sd.life}
      restPlankY={PLANK_REST_TOP_Y}
      restBenchY={BENCH_TOP_Y}
      plankHalfX={plank.size[0] / 2}
      plankZ={[plank.offsetZ - plank.size[2] / 2, plank.offsetZ + plank.size[2] / 2]}
      benchHalfX={bench.top[0] / 2}
      benchZ={[bench.offsetZ - bench.top[2] / 2, bench.offsetZ + bench.top[2] / 2]}
      floorY={FLOOR_Y}
    />
  );
}
