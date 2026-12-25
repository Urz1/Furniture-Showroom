/**
 * Samples ATMOSPHERE (timeline.ts) at a progress value. Pure and allocation-free after setup, so
 * the render loop can call it every frame.
 */
import { Color } from 'three';
import { clamp01 } from './chapters';
import { ATMOSPHERE, type AtmosphereKey } from './timeline';

export interface AtmosphereSample {
  background: Color;
  fog: Color;
  fogDensity: number;
  placeholder: number;
}

export function createAtmosphereSample(): AtmosphereSample {
  return { background: new Color(), fog: new Color(), fogDensity: 0, placeholder: 0 };
}

interface ParsedKey {
  at: number;
  background: Color;
  fog: Color;
  fogDensity: number;
  placeholder: number;
}

function parse(keys: readonly AtmosphereKey[]): ParsedKey[] {
  return keys.map((k) => ({
    at: k.at,
    background: new Color(k.background),
    fog: new Color(k.fog),
    fogDensity: k.fogDensity,
    placeholder: k.placeholder,
  }));
}

const parsedDefault = parse(ATMOSPHERE);

/** Writes the blended atmosphere at progress p into out. Keys must be sorted by `at`. */
export function sampleAtmosphere(
  p: number,
  out: AtmosphereSample,
  keys: readonly ParsedKey[] = parsedDefault,
): AtmosphereSample {
  const first = keys[0]!;
  const last = keys[keys.length - 1]!;
  let a = first;
  let b = first;
  if (p >= last.at) {
    a = last;
    b = last;
  } else if (p > first.at) {
    for (let i = 1; i < keys.length; i++) {
      if (p <= keys[i]!.at) {
        a = keys[i - 1]!;
        b = keys[i]!;
        break;
      }
    }
  }
  const t = b.at > a.at ? clamp01((p - a.at) / (b.at - a.at)) : 0;
  out.background.copy(a.background).lerp(b.background, t);
  out.fog.copy(a.fog).lerp(b.fog, t);
  out.fogDensity = a.fogDensity + (b.fogDensity - a.fogDensity) * t;
  out.placeholder = a.placeholder + (b.placeholder - a.placeholder) * t;
  return out;
}

export const parseAtmosphereKeys = parse;

/** The atmosphere this frame, written by the Atmosphere component and read by anything else. */
export const currentAtmosphere = createAtmosphereSample();
