/**
 * Hand-held camera drift, layered on top of the story's camera rig (Realism.md: camera realism).
 *
 * Two sources:
 * - synthetic: slow incommensurate sines weighted 1/f per axis (HANDHELD.frequencies), the
 *   spectrum of a person holding a camera still;
 * - a real camera track (CSV or JSON from a tracker / phone gyro / Blender export): resampled,
 *   with the slow trend (the operator's intended move) removed, so only the shake is layered on
 *   our own move; it loops with a crossfade.
 *
 * Output: 6 numbers [tx, ty, tz (m), rx, ry, rz (rad)] in camera-local axes. Pure and
 * allocation-free per sample.
 */
import { HANDHELD } from '../config';

export type Drift = Float32Array; // length 6

const DEG = Math.PI / 180;

/** Fixed per-axis phases (golden-ratio spread) so the axes never move in step. */
const PHASES = Array.from(
  { length: 6 * HANDHELD.frequencies.length },
  (_, i) => (i * 0.618034 * 2 * Math.PI) % (2 * Math.PI),
);
/** 1/f weights, normalised so each axis peaks near 1. */
const WEIGHTS = (() => {
  const w = HANDHELD.frequencies.map((f) => 1 / f);
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / sum);
})();
const PEAK = [
  HANDHELD.positionMm[0] / 1000,
  HANDHELD.positionMm[1] / 1000,
  HANDHELD.positionMm[2] / 1000,
  HANDHELD.rotationDeg[0] * DEG,
  HANDHELD.rotationDeg[1] * DEG,
  HANDHELD.rotationDeg[2] * DEG,
];

/** Synthetic drift at time t (s), scaled by amount. */
export function syntheticDrift(t: number, amount: number, out: Drift): Drift {
  const freqs = HANDHELD.frequencies;
  for (let a = 0; a < 6; a++) {
    let v = 0;
    for (let k = 0; k < freqs.length; k++) {
      v += WEIGHTS[k]! * Math.sin(2 * Math.PI * freqs[k]! * t + PHASES[a * freqs.length + k]!);
    }
    out[a] = v * PEAK[a]! * amount;
  }
  return out;
}

export interface CameraTrack {
  /** Samples per second. */
  rate: number;
  /** 6 values per sample: tx ty tz (m), rx ry rz (rad); trend removed. */
  samples: Float32Array;
  count: number;
}

const COLUMN_ALIASES: Record<string, number> = {
  tx: 0,
  x: 0,
  posx: 0,
  px: 0,
  ty: 1,
  y: 1,
  posy: 1,
  py: 1,
  tz: 2,
  z: 2,
  posz: 2,
  pz: 2,
  rx: 3,
  pitch: 3,
  rotx: 3,
  ry: 4,
  yaw: 4,
  roty: 4,
  rz: 5,
  roll: 5,
  rotz: 5,
};

/**
 * Parse a camera track. CSV: a header row with a time column (t, time, s) or frame column (frame,
 * with `fps` passed) plus any of tx ty tz (metres) and rx ry rz (degrees); missing axes are 0.
 * JSON: { fps, frames: [[tx, ty, tz, rx, ry, rz], ...] } (metres, degrees).
 */
export function parseCameraTrack(text: string, fps = 24): CameraTrack {
  let times: number[] = [];
  let rows: number[][] = [];
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    const json = JSON.parse(trimmed) as { fps?: number; frames?: number[][] };
    const rate = json.fps ?? fps;
    rows = (json.frames ?? []).map((f) => [0, 1, 2, 3, 4, 5].map((i) => Number(f[i] ?? 0)));
    times = rows.map((_, i) => i / rate);
  } else {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
    const head = lines[0]!.split(/[,;\t]/).map((h) =>
      h
        .trim()
        .toLowerCase()
        .replace(/[^a-z]/g, ''),
    );
    const tCol = head.findIndex((h) => h === 't' || h === 'time' || h === 's' || h === 'seconds');
    const fCol = head.findIndex((h) => h === 'frame' || h === 'f');
    if (tCol < 0 && fCol < 0) throw new Error('camera track needs a time or frame column');
    const map = head.map((h) => COLUMN_ALIASES[h] ?? -1);
    for (const l of lines.slice(1)) {
      const v = l.split(/[,;\t]/).map(Number);
      times.push(tCol >= 0 ? v[tCol]! : v[fCol]! / fps);
      const row = [0, 0, 0, 0, 0, 0];
      map.forEach((axis, c) => {
        if (axis >= 0 && Number.isFinite(v[c])) row[axis] = v[c]!;
      });
      rows.push(row);
    }
  }
  if (rows.length < 4) throw new Error('camera track is too short');
  for (const r of rows) for (let a = 3; a < 6; a++) r[a]! *= DEG;
  return detrend(resample(times, rows, fps), HANDHELD.trendSeconds);
}

/** Uniform resampling (linear) at `rate`. */
function resample(times: number[], rows: number[][], rate: number): CameraTrack {
  const t0 = times[0]!;
  const duration = times[times.length - 1]! - t0;
  const count = Math.max(2, Math.floor(duration * rate) + 1);
  const samples = new Float32Array(count * 6);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const t = t0 + i / rate;
    while (j < times.length - 2 && times[j + 1]! < t) j++;
    const span = times[j + 1]! - times[j]! || 1;
    const f = Math.min(1, Math.max(0, (t - times[j]!) / span));
    for (let a = 0; a < 6; a++) samples[i * 6 + a] = rows[j]![a]! * (1 - f) + rows[j + 1]![a]! * f;
  }
  return { rate, samples, count };
}

/** Subtract a centred moving average `window` seconds wide: only the shake remains. */
export function detrend(track: CameraTrack, window: number): CameraTrack {
  const half = Math.max(1, Math.round((window * track.rate) / 2));
  const out = new Float32Array(track.samples.length);
  for (let i = 0; i < track.count; i++) {
    const lo = Math.max(0, i - half);
    const hi = Math.min(track.count - 1, i + half);
    for (let a = 0; a < 6; a++) {
      let s = 0;
      for (let k = lo; k <= hi; k++) s += track.samples[k * 6 + a]!;
      out[i * 6 + a] = track.samples[i * 6 + a]! - s / (hi - lo + 1);
    }
  }
  return { ...track, samples: out };
}

function at(track: CameraTrack, i: number, a: number): number {
  return track.samples[(((i % track.count) + track.count) % track.count) * 6 + a]!;
}

/**
 * Sample a track at time t (s), looping seamlessly: the loop is `duration - fade` long, and its
 * first `fade` seconds blend from the track's tail into its head, so the wrap point is continuous.
 */
export function sampleTrack(track: CameraTrack, t: number, amount: number, out: Drift): Drift {
  const duration = (track.count - 1) / track.rate;
  const fade = Math.min(HANDHELD.loopCrossfade, duration / 3);
  const period = duration - fade;
  const tt = ((t % period) + period) % period;
  const w = tt < fade ? 1 - tt / fade : 0;
  for (let a = 0; a < 6; a++) {
    const head = read(track, tt, a);
    out[a] = (w > 0 ? head * (1 - w) + read(track, tt + period, a) * w : head) * amount;
  }
  return out;
}

function read(track: CameraTrack, time: number, a: number): number {
  const x = Math.min(track.count - 1, Math.max(0, time * track.rate));
  const i = Math.min(track.count - 2, Math.floor(x));
  const f = x - i;
  return at(track, i, a) * (1 - f) + at(track, i + 1, a) * f;
}
