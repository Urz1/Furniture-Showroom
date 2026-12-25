'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { smoothstep } from '@/story/chapters';
import { storyState } from '@/story/storyState';
import { useAppStore } from '@/store/useAppStore';
import { FOREST } from './config';

/** Seconds of generated noise in the looping wind buffer. */
const NOISE_SECONDS = 3;
/** Suspend the audio context this long (ms) after sound is turned off, to save battery. */
const SUSPEND_AFTER_MS = 1500;
/** Only reschedule the volume when the target moves by more than this. */
const VOLUME_EPSILON = 0.002;

interface ForestAudio {
  ctx: AudioContext;
  master: GainNode;
  lastTarget: number;
}

/** Wind: looping low-passed noise whose cutoff and level gust on a slow oscillator. */
function buildWind(ctx: AudioContext, out: AudioNode): void {
  const s = FOREST.sound;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Brown-ish noise (integrated white noise) sounds like air rather than hiss.
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = (s.windCutoff[0] + s.windCutoff[1]) / 2;
  const level = ctx.createGain();
  level.gain.value = 0.7;
  const gust = ctx.createOscillator();
  gust.frequency.value = s.gustRate;
  const gustToCutoff = ctx.createGain();
  gustToCutoff.gain.value = (s.windCutoff[1] - s.windCutoff[0]) / 2;
  const gustToLevel = ctx.createGain();
  gustToLevel.gain.value = 0.3;
  gust.connect(gustToCutoff).connect(filter.frequency);
  gust.connect(gustToLevel).connect(level.gain);
  noise.connect(filter).connect(level).connect(out);
  noise.start();
  gust.start();
}

async function buildBirds(ctx: AudioContext, out: AudioNode, url: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) return;
  const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const gain = ctx.createGain();
  gain.gain.value = FOREST.sound.birdsVolume;
  src.connect(gain).connect(out);
  src.start();
}

/**
 * The forest's sound bed, behind the sound toggle. The audio context is only created once the
 * visitor turns sound on; volume follows how much of the forest is on screen.
 */
export function ForestSound() {
  const soundOn = useAppStore((s) => s.soundOn);
  const audio = useRef<ForestAudio | null>(null);

  useEffect(() => {
    if (!soundOn) {
      const a = audio.current;
      if (!a) return;
      const timer = window.setTimeout(() => void a.ctx.suspend(), SUSPEND_AFTER_MS);
      return () => window.clearTimeout(timer);
    }
    if (!audio.current) {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      buildWind(ctx, master);
      if (FOREST.sound.birdsUrl) void buildBirds(ctx, master, FOREST.sound.birdsUrl);
      audio.current = { ctx, master, lastTarget: 0 };
    }
    void audio.current.ctx.resume();
  }, [soundOn]);

  useEffect(
    () => () => {
      void audio.current?.ctx.close();
      audio.current = null;
    },
    [],
  );

  useFrame(() => {
    const a = audio.current;
    if (!a) return;
    const s = FOREST.sound;
    const presence = 1 - smoothstep(s.fadeOut[0], s.fadeOut[1], storyState.progress);
    const target = soundOn ? s.volume * presence : 0;
    if (Math.abs(target - a.lastTarget) < VOLUME_EPSILON) return;
    a.master.gain.setTargetAtTime(target, a.ctx.currentTime, s.glide / 3);
    a.lastTarget = target;
  });

  return null;
}
