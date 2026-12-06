/**
 * A second line written against the melody and the bass, as in species counterpoint: it moves by
 * step or holds a common tone, avoids parallel fifths and octaves with both outer voices, leans on
 * the chord's third and seventh, and ties a note over the bar into a suspension that resolves down
 * by step. It reads only the plain melody and the chords, never a bar's own bytes, so a changed
 * byte still changes only its own bar.
 */

import type { ChordAt, MelodyNote } from './melody.ts';
import { type Chord, type Key, type Meter, bassDegree, fit, half, isChordTone, mod } from './theory.ts';

export interface CounterSpec {
  /** MIDI range of the line. */
  low: number;
  high: number;
  /** Steps per note: the half bar by default, or the whole bar. */
  every?: 'half' | 'bar';
  /** Tie a note over into the next chord where it then falls a step. */
  suspensions?: boolean;
}

interface Slot {
  step: number;
  len: number;
  chord: Chord;
  /** Melody pitch sounding at the slot's start, or NaN. */
  top: number;
  bass: number;
}

const PERFECT = (a: number) => a === 0 || a === 7;

/** Motion cost by size in semitones: steps are free, a held note nearly so, leaps cost more. */
function motionCost(d: number): number {
  const a = Math.abs(d);
  if (a === 6) return 9;
  return a === 0 ? 0.4 : a <= 2 ? 0 : a <= 4 ? 1 : a === 5 ? 2.5 : a === 7 ? 3.5 : 6 + 0.3 * a;
}

export function counterLine(
  melody: readonly MelodyNote[], chordAt: ChordAt, bars: number, meter: Meter, key: Key, shift: number, spec: CounterSpec,
): MelodyNote[] {
  const every = spec.every === 'bar' ? meter.steps : half(meter);
  const sorted = melody.filter((n) => !n.voice).slice().sort((a, b) => a.step - b.step);
  const pitchOf = (d: number, c: Chord) => key.pitch(d, c) + shift;
  const slots: Slot[] = [];
  let mi = 0;
  for (let step = 0; step < bars * meter.steps; step += every) {
    const bar = Math.floor(step / meter.steps);
    const chord = chordAt(bar, step % meter.steps);
    while (mi + 1 < sorted.length && sorted[mi + 1].step <= step) mi++;
    const m = sorted[mi];
    const top = m && m.step <= step + 1 && m.step + m.len > step ? m.pitch ?? pitchOf(m.degree, chordAt(Math.floor(m.step / meter.steps), m.step % meter.steps)) : NaN;
    slots.push({ step, len: every, chord, top, bass: fit(pitchOf(bassDegree(chord), chord), 36, 47) });
  }
  if (!slots.length) return [];
  const centre = (spec.low + spec.high) / 2;
  // Candidates: chord tones in range and below the melody by at least a minor third.
  const cands = slots.map((s) => {
    const out: Array<{ d: number; p: number; cost: number }> = [];
    for (let d = -21; d <= 28; d++) {
      if (!isChordTone(d, s.chord)) continue;
      const p = pitchOf(d, s.chord);
      if (p < spec.low || p > spec.high || p - s.bass < 3) continue;
      if (Number.isFinite(s.top) && p > s.top - 3) continue;
      const pos = mod(d - s.chord.root, 7);
      let cost = Math.abs(p - centre) * 0.08;
      if (pos === 2) cost -= 0.5;
      else if (pos === 6) cost -= 0.6;
      else if (pos === 0) cost += 0.4;
      if (Number.isFinite(s.top) && mod(s.top - p, 12) === 0) cost += 2.5;
      out.push({ d, p, cost });
    }
    if (!out.length) {
      // Nothing fits under the melody: sit on the chord's third an octave below it.
      const d = s.chord.root + 2;
      const p = fit(pitchOf(d, s.chord), spec.low, spec.high);
      out.push({ d: d + 7 * Math.round((p - pitchOf(d, s.chord)) / 12), p, cost: 5 });
    }
    return out;
  });
  // Viterbi over the slots.
  const score: number[][] = cands.map((c) => c.map(() => Infinity));
  const from: number[][] = cands.map((c) => c.map(() => -1));
  cands[0].forEach((c, j) => (score[0][j] = c.cost));
  for (let i = 1; i < slots.length; i++) {
    const [s0, s1] = [slots[i - 1], slots[i]];
    cands[i].forEach((c, j) => {
      cands[i - 1].forEach((b, k) => {
        let cost = score[i - 1][k] + c.cost + motionCost(c.p - b.p);
        const move = c.p - b.p;
        if (move && Number.isFinite(s0.top) && Number.isFinite(s1.top)) {
          const up = s1.top - s0.top;
          if (up && Math.sign(up) === Math.sign(move) && mod(s0.top - b.p, 12) === mod(s1.top - c.p, 12) && PERFECT(mod(s1.top - c.p, 12))) cost += 15;
          if (up && Math.sign(up) === -Math.sign(move)) cost -= 0.3;
        }
        const down = s1.bass - s0.bass;
        if (move && down && Math.sign(down) === Math.sign(move) && mod(b.p - s0.bass, 12) === mod(c.p - s1.bass, 12) && PERFECT(mod(c.p - s1.bass, 12))) cost += 12;
        if (cost < score[i][j]) [score[i][j], from[i][j]] = [cost, k];
      });
    });
  }
  let j = score[slots.length - 1].reduce((b, v, k, all) => (v < all[b] ? k : b), 0);
  const pick: Array<{ d: number; p: number }> = [];
  for (let i = slots.length - 1; i >= 0; i--) {
    pick[i] = cands[i][j];
    j = from[i][j];
  }
  const out: MelodyNote[] = [];
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    const last = out[out.length - 1];
    // A held common tone ties over, unless a new bar begins.
    if (last && last.degree === pick[i].d && s.step % meter.steps && last.step + last.len === s.step) {
      last.len += s.len;
      continue;
    }
    out.push({ step: s.step, len: s.len, degree: pick[i].d, voice: 1 });
  }
  if (!spec.suspensions) return out;
  // Suspensions: a note a step above the next one, foreign to the next chord, holds over half
  // of it and then falls; never where the melody already sounds the note it falls to.
  for (let i = 0; i + 1 < out.length; i++) {
    const [a, b] = [out[i], out[i + 1]];
    if (a.degree - b.degree !== 1 || b.len < 4) continue;
    const bar = Math.floor(b.step / meter.steps);
    const chord = chordAt(bar, b.step % meter.steps);
    if (isChordTone(a.degree, chord)) continue;
    const slot = slots.find((s) => s.step === b.step);
    if (slot && Number.isFinite(slot.top) && mod(slot.top - pitchOf(b.degree, chord), 12) === 0) continue;
    const hold = b.len / 2;
    a.len += hold;
    b.step += hold;
    b.len -= hold;
  }
  return out;
}
