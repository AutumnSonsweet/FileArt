/**
 * The file played as sound: every byte one sample of unsigned 8-bit PCM at 8 kHz, mono, as with
 * `cat file > /dev/dsp` or Audacity's File > Import > Raw Data. A reimplementation of the idea.
 *
 * Changes: a one-pole DC blocker keeps a constant fill (zeros, 0xFF) silent rather than a held
 * offset (any overshoot it causes is scaled back within -1..1), and long files are capped. Up to 60 seconds (480,000 bytes) the whole file plays; past
 * that, 60 one-second excerpts taken at even steps through the file play in order, joined with
 * 4 ms fades so the joins do not click.
 */

import type { FileProfile, Score } from '../../core/types.ts';
import { type Sound, offsetLabel, sectionParts, soundScore } from './audio.ts';

const RATE = 8000;
const SECONDS = 60;
const CAP = SECONDS * RATE;
const EXCERPT = RATE;
const FADE = 32;

/** Remove the constant offset, then bring any overshoot back within -1..1. */
function blockDc(x: Float32Array): void {
  let px = 0;
  let py = 0;
  let peak = 0;
  for (let i = 0; i < x.length; i++) {
    const y = x[i] - px + 0.995 * py;
    px = x[i];
    x[i] = py = y;
    peak = Math.max(peak, Math.abs(x[i]));
  }
  if (peak > 1) for (let i = 0; i < x.length; i++) x[i] /= peak;
}

export function rawSound(bytes: Uint8Array, profile: FileProfile): Score {
  const n = bytes.length;
  let samples: Float32Array;
  let map: Sound['map'];
  let parts: Sound['parts'];
  if (n <= CAP) {
    samples = new Float32Array(n);
    for (let i = 0; i < n; i++) samples[i] = (bytes[i] - 128) / 128;
    map = [[0, 0], [n / RATE, n]];
    parts = sectionParts(profile, n / RATE);
  } else {
    const count = CAP / EXCERPT;
    samples = new Float32Array(CAP);
    map = [];
    parts = [];
    for (let k = 0; k < count; k++) {
      const start = Math.floor((k * (n - EXCERPT)) / (count - 1));
      for (let j = 0; j < EXCERPT; j++) {
        let x = (bytes[start + j] - 128) / 128;
        if (k > 0 && j < FADE) x *= j / FADE;
        if (k < count - 1 && j >= EXCERPT - FADE) x *= (EXCERPT - 1 - j) / FADE;
        samples[k * EXCERPT + j] = x;
      }
      map.push([k, start], [k + 1, start + EXCERPT]);
      if (k % 5 === 0) parts.push({ seconds: k, label: offsetLabel(start) });
    }
  }
  blockDc(samples);
  return soundScore({
    rate: RATE,
    samples,
    bpm: 120,
    key: { zh: '无符号 8 位，8 kHz', en: 'Unsigned 8-bit, 8 kHz' },
    map,
    parts,
  });
}
