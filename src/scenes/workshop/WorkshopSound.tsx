'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { storyState } from '@/story/storyState';
import { useAppStore } from '@/store/useAppStore';
import { WORKSHOP } from './config';
import { groupProgress, SEAT_T, type PartGroup } from './table';

/** Seconds of generated noise in the looping cut-noise buffer. */
const NOISE_SECONDS = 2;
/** Suspend the audio context this long (ms) after sound is turned off. */
const SUSPEND_AFTER_MS = 1500;
/** Only reschedule when the level or pitch target moves by more than these. */
const LEVEL_EPSILON = 0.002;
const PITCH_EPSILON = 0.5;
/** Ignore frame gaps longer than this (s) when measuring scroll speed (background tab). */
const MAX_DT = 0.1;

interface SawAudio {
  ctx: AudioContext;
  master: GainNode;
  /** Short noise burst for joint clicks, and the clicks' own output (not gated by the saw). */
  clickBuffer: AudioBuffer;
  clickOut: GainNode;
  motor: OscillatorNode;
  lastLevel: number;
  lastPitch: number;
}

interface Meter {
  lastProgress: number;
  speed: number;
  /** Each assembly group's progress last frame (NaN until the first frame: no click on load). */
  groups: Record<PartGroup, number>;
}

/** Seconds of noise in a click. */
const CLICK_SECONDS = 0.12;
/** Envelope floor for the exponential decay (it cannot reach 0). */
const CLICK_FLOOR = 0.0001;

/** Motor (a low sawtooth, softened) plus band-passed noise for the teeth in the wood. */
function build(ctx: AudioContext): SawAudio {
  const s = WORKSHOP.sound;
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  const motor = ctx.createOscillator();
  motor.type = 'sawtooth';
  motor.frequency.value = s.pitch[0];
  const soften = ctx.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = s.pitch[1] * 4;
  motor.connect(soften).connect(master);
  motor.start();

  const buffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = s.cutBand;
  band.Q.value = s.cutQ;
  const cut = ctx.createGain();
  cut.gain.value = s.cutLevel;
  noise.connect(band).connect(cut).connect(master);
  noise.start();

  const clickBuffer = ctx.createBuffer(
    1,
    Math.round(ctx.sampleRate * CLICK_SECONDS),
    ctx.sampleRate,
  );
  const click = clickBuffer.getChannelData(0);
  for (let i = 0; i < click.length; i++) click[i] = Math.random() * 2 - 1;
  const clickOut = ctx.createGain();
  clickOut.gain.value = 1;
  clickOut.connect(ctx.destination);

  return { ctx, master, motor, clickBuffer, clickOut, lastLevel: 0, lastPitch: s.pitch[0] };
}

/** A soft wooden knock: band-passed noise with a fast decay. (Nodes are made per click: an
 *  event, three times in the story, not per frame.) */
function playClick(a: SawAudio): void {
  const k = WORKSHOP.click;
  const t = a.ctx.currentTime;
  const src = a.ctx.createBufferSource();
  src.buffer = a.clickBuffer;
  const band = a.ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = k.band;
  band.Q.value = k.q;
  const env = a.ctx.createGain();
  env.gain.setValueAtTime(k.volume, t);
  env.gain.exponentialRampToValueAtTime(CLICK_FLOOR, t + k.decay);
  src.connect(band).connect(env).connect(a.clickOut);
  src.start(t);
  src.stop(t + CLICK_SECONDS);
}

/** Clicks when a group of parts first seats while scrolling forward. */
function updateClicks(a: SawAudio | null, m: Meter, soundOn: boolean): void {
  const lock = storyState.beats.lockJoints;
  for (const group of GROUPS) {
    const g = groupProgress(group, lock);
    const last = m.groups[group];
    m.groups[group] = g;
    if (a && soundOn && last < SEAT_T && g >= SEAT_T) playClick(a);
  }
}

const GROUPS = Object.keys(WORKSHOP.table.assemble) as PartGroup[];

function update(a: SawAudio | null, m: Meter, soundOn: boolean, dt: number): void {
  updateClicks(a, m, soundOn);
  const s = WORKSHOP.sound;
  const p = storyState.progress;
  const step = dt > 0 && dt < MAX_DT ? Math.abs(p - m.lastProgress) / dt : 0;
  m.lastProgress = p;
  // Ease the measured speed so the motor spins up and down rather than flickering.
  const k = 1 - Math.exp(-dt / s.speedSmoothing);
  m.speed += (step - m.speed) * k;
  if (!a) return;
  const beat = storyState.beats.saw;
  const cutting = beat > 0 && beat < 1;
  const drive = cutting ? Math.min(m.speed / s.fullSpeed, 1) : 0;
  const level = soundOn ? s.volume * drive : 0;
  const pitch = s.pitch[0] + (s.pitch[1] - s.pitch[0]) * drive;
  if (Math.abs(level - a.lastLevel) > LEVEL_EPSILON) {
    a.master.gain.setTargetAtTime(level, a.ctx.currentTime, s.glide / 3);
    a.lastLevel = level;
  }
  if (Math.abs(pitch - a.lastPitch) > PITCH_EPSILON) {
    a.motor.frequency.setTargetAtTime(pitch, a.ctx.currentTime, s.glide / 3);
    a.lastPitch = pitch;
  }
}

/**
 * Workshop sound, behind the sound toggle. The saw: silent unless the blade is cutting and the visitor is
 * scrolling. Pitch and level follow scroll speed, so it stops when scrolling stops. Synthesised:
 * no audio download. Plus a soft click as each group of table parts seats in its joints.
 */
export function WorkshopSound() {
  const soundOn = useAppStore((s) => s.soundOn);
  const audio = useRef<SawAudio | null>(null);
  const meter = useRef<Meter>({
    lastProgress: 0,
    speed: 0,
    groups: { legs: Number.NaN, aprons: Number.NaN, top: Number.NaN },
  });

  useEffect(() => {
    if (!soundOn) {
      const a = audio.current;
      if (!a) return;
      const timer = window.setTimeout(() => void a.ctx.suspend(), SUSPEND_AFTER_MS);
      return () => window.clearTimeout(timer);
    }
    audio.current ??= build(new AudioContext());
    void audio.current.ctx.resume();
  }, [soundOn]);

  useEffect(
    () => () => {
      void audio.current?.ctx.close();
      audio.current = null;
    },
    [],
  );

  useFrame((_, dt) => update(audio.current, meter.current, soundOn, dt));
  return null;
}
