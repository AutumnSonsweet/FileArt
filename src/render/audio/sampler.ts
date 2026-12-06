/**
 * The sampler voice: plays one note from a recorded instrument into a scratch buffer, like the
 * synthesizer voices in voices.ts. It picks the zone for the key and velocity, resamples it to
 * the note's pitch with cubic interpolation, loops sustained sounds, and closes with a release.
 */

import type { Instrument, Patch } from '../../core/types.ts';
import type { SampleSet } from './bank.ts';
import { exp, exp2 } from './math.ts';

/** How each instrument plays: how it lets a note go, and whether it can swell in. */
interface Playing {
  /** Release after note-off, seconds. A key may set its own (the piano's dampers). */
  release: number | ((pitch: number) => number);
  /** Sustained (bowed, blown) sounds may take a slower attack from the patch. */
  bowed?: boolean;
}

const PLAYING: Record<Exclude<Instrument, 'celesta' | 'choir' | 'horn'>, Playing> & Partial<Record<Instrument, Playing>> = {
  // Dampers stop the bass slowly and the treble quickly; the top keys have none and ring on.
  piano: { release: (p) => (p >= 89 ? 2.5 : 0.1 + 0.35 * Math.max(0, Math.min(1, (64 - p) / 40))) },
  harpsichord: { release: 0.12 },
  harp: { release: 0.9 },
  guitar: { release: 0.35 },
  marimba: { release: 0.4 },
  violin: { release: 0.28, bowed: true },
  viola: { release: 0.3, bowed: true },
  cello: { release: 0.32, bowed: true },
  contrabass: { release: 0.35, bowed: true },
  strings: { release: 0.35, bowed: true },
  flute: { release: 0.16, bowed: true },
  clarinet: { release: 0.14, bowed: true },
  oboe: { release: 0.14, bowed: true },
};

/** For an instrument with recordings but no entry above. */
const PLAIN: Playing = { release: 0.25 };

/** Seconds a slide takes to reach the written pitch, as in the synthesizer. */
const GLIDE = 0.09;
/** Notes further than this outside the recorded range move by octaves toward it. */
const STRETCH = 6;

/** Samples needed for a note before `renderSampled` trims it. */
export function sampledLength(set: SampleSet, p: Patch, pitch: number, seconds: number, sr: number): number {
  return Math.max(64, Math.ceil((seconds + release(set.name, p, pitch)) * sr));
}

function release(name: Instrument, p: Patch, pitch: number): number {
  const r = (PLAYING[name] ?? PLAIN).release;
  const own = typeof r === 'number' ? r : r(pitch);
  // A longer release on the patch (a pedal, a lingering bow) is kept.
  return Math.min(3, Math.max(own, p.release ?? 0));
}

/**
 * Render one note into `buf` (at least `sampledLength` long) and return the samples written.
 * Output is at unit level like the synthesizer voices; the mixer applies the velocity.
 */
export function renderSampled(
  buf: Float32Array, set: SampleSet, p: Patch, pitch: number, seconds: number, vel: number, slide: number, sr: number,
): number {
  let target = pitch;
  while (target < set.low - STRETCH) target += 12;
  while (target > set.high + STRETCH) target -= 12;
  const zone = set.pick(target, vel);
  const d = zone.samples();
  const frames = zone.frames;
  const loopLen = frames - zone.loopStart;
  const step0 = (zone.rate / sr) * exp2((target - zone.root) / 12);

  const rel = release(set.name, p, pitch);
  const len = sampledLength(set, p, pitch, seconds, sr);
  const off = Math.round(seconds * sr);
  const fall = exp(-5 / (rel * sr));
  // A ringing loop keeps decaying at the recording's rate, sped up with the pitch.
  const ring = zone.decay > 0 ? exp((-zone.decay * step0) / zone.rate) : 1;
  const attack = (PLAYING[set.name] ?? PLAIN).bowed && (p.attack ?? 0) > 0.03 ? Math.round(p.attack! * sr) : 0;
  const glide = slide ? Math.round(GLIDE * sr) : 0;

  let pos = 0;
  let level = 1;
  let tail = 1;
  let n = 0;
  for (; n < len; n++) {
    if (pos >= frames) {
      if (!zone.loops) break;
      pos -= loopLen;
    }
    const k = Math.floor(pos);
    const t = pos - k;
    // Catmull-Rom over d[k .. k+3], which hold frames k-1 .. k+2 (one guard sample in front).
    const xm = d[k];
    const x0 = d[k + 1];
    const x1 = d[k + 2];
    const x2 = d[k + 3];
    const c1 = 0.5 * (x1 - xm);
    const c2 = xm - 2.5 * x0 + 2 * x1 - 0.5 * x2;
    const c3 = 0.5 * (x2 - xm) + 1.5 * (x0 - x1);
    let y = ((c3 * t + c2) * t + c1) * t + x0;

    if (n >= off) level *= fall;
    if (ring !== 1 && pos >= zone.loopStart) tail *= ring;
    y *= level * tail;
    if (n < attack) y *= n / attack;
    buf[n] = y;

    if (n < glide) {
      const u = 1 - n / glide;
      pos += step0 * exp2((slide * u * u) / 12);
    } else pos += step0;
  }
  // Never end on a click.
  const fade = Math.min(n, 96);
  for (let i = 0; i < fade; i++) buf[n - 1 - i] *= i / fade;
  return n;
}
