/** Accompaniment building blocks shared by the styles. Steps are 16ths inside the bar. */

import type { BarContext } from './compose.ts';
import { harmonyBelow } from './melody.ts';
import { type Chord, PENTATONIC, bassDegree, chordDegrees, fit, mod, voice } from './theory.ts';

export type Hit = readonly [step: number, len: number, vel: number];

function tones(ctx: BarContext, chord: Chord): number[] {
  return chordDegrees(chord).map((d) => ctx.pitch(d, chord));
}

/** Strike voiced chords at the given steps; voicings move smoothly from bar to bar. */
export function comp(ctx: BarContext, hits: readonly Hit[], low: number, high: number, vel = 1, { roll = 0 } = {}): void {
  if (ctx.final) hits = [[0, ctx.steps, 0.8]];
  for (const [step, len, v] of hits) {
    if (step >= ctx.steps) continue;
    const chord = ctx.chordAt(step);
    const pitches = voice(tones(ctx, chord), ctx.state.voicing ?? null, low, high);
    ctx.state.voicing = pitches;
    const spread = ctx.final ? 0.25 : roll;
    pitches.forEach((p, i) => ctx.emit(step + i * spread, len - i * spread, p, v * vel * (i === 0 ? 1 : 0.85)));
  }
}

/** Chord tones from `low` to `high`, ascending. */
export function ladder(ctx: BarContext, chord: Chord, low: number, high: number): number[] {
  const pcs = new Set(tones(ctx, chord).map((p) => mod(p, 12)));
  const out: number[] = [];
  for (let p = low; p <= high; p++) if (pcs.has(mod(p, 12))) out.push(p);
  return out;
}

/** Scale tones from `low` to `high`, ascending; with `pentatonic`, only the mode's five notes. */
export function scale(ctx: BarContext, low: number, high: number, pentatonic = false): number[] {
  const steps = pentatonic ? PENTATONIC[ctx.key.mode] : [0, 1, 2, 3, 4, 5, 6];
  const pcs = new Set(steps.map((d) => mod(ctx.pitch(d), 12)));
  const out: number[] = [];
  for (let p = low; p <= high; p++) if (pcs.has(mod(p, 12))) out.push(p);
  return out;
}

/**
 * Walk the chord ladder with a repeating index pattern, one note every `every` 16ths.
 * With `pedal`, notes ring until the harmony changes. Negative indices are rests.
 */
export function arpeggio(
  ctx: BarContext, pattern: readonly number[], every: number, low: number, high: number, vel: number,
  { accent = 0.25, pedal = false, from = 0 } = {},
): void {
  if (ctx.final) {
    ladder(ctx, ctx.chordAt(0), low, high).slice(0, 5).forEach((p, i) => ctx.emit(i, ctx.steps - i, p, vel * 0.8));
    return;
  }
  for (let step = from, i = 0; step < ctx.steps; step += every, i++) {
    const chord = ctx.chordAt(step);
    const rungs = ladder(ctx, chord, low, high);
    const idx = pattern[i % pattern.length];
    if (!rungs.length || idx < 0) continue;
    let len = every;
    if (pedal) {
      let end = step + every;
      while (end < ctx.steps && ctx.chordAt(end) === chord) end++;
      len = end - step;
    }
    const strong = ctx.meter.pulses.includes(step) ? 1 : 1 - accent;
    ctx.emit(step, len, rungs[idx % rungs.length], vel * strong);
  }
}

/** Bass note of the chord at `step` (its root, or the third or fifth of an inversion), placed in [low, low + 11]. */
export function root(ctx: BarContext, step: number, low: number): number {
  const chord = ctx.chordAt(step);
  return fit(ctx.pitch(bassDegree(chord), chord), low, low + 11);
}

/**
 * Bass figure, one character per `every` 16ths: r root, o octave, f fifth, t third,
 * s the scale step above, a approach to the next bar's root, . rest.
 */
export function bass(ctx: BarContext, figure: string, every: number, low: number, vel: number, len = every): void {
  if (ctx.final) {
    ctx.emit(0, ctx.steps, root(ctx, 0, low), vel);
    return;
  }
  for (let i = 0; i < figure.length; i++) {
    const kind = figure[i];
    const step = i * every;
    if (kind === '.' || step >= ctx.steps) continue;
    const chord = ctx.chordAt(step);
    const r = root(ctx, step, low);
    let pitch = r;
    if (kind === 'o') pitch = r + 12;
    else if (kind === 'f') pitch = fit(ctx.pitch(chord.root + 4, chord), r, r + 11);
    else if (kind === 't') pitch = fit(ctx.pitch(chord.root + 2, chord), r, r + 11);
    else if (kind === 's') pitch = fit(ctx.pitch(chord.root + 1, chord), r, r + 11);
    else if (kind === 'a') pitch = approach(ctx, r, low);
    // A passing bass note that lands on the melody's own note would move with it in octaves.
    if (kind !== 'r' && kind !== 'o' && ctx.melody.some((n) => n.step === step && mod((n.pitch ?? ctx.pitch(n.degree, chord)) - pitch, 12) === 0)) continue;
    ctx.emit(step, len, pitch, vel * (ctx.meter.pulses.includes(step) ? 1 : 0.82));
  }
}

/** A note a step or half step from the next bar's root, coming from the side of `from`. */
function approach(ctx: BarContext, from: number, low: number): number {
  const target = fit(ctx.pitch(bassDegree(ctx.next), ctx.next), low, low + 11);
  if (target === from) return from + 7 > low + 14 ? from - 5 : from + 7;
  return target + (target > from ? -1 : 1);
}

/** A walking bass line: a note on every beat, chord tones first, a chromatic step into the next bar. */
export function walk(ctx: BarContext, low: number, vel: number): void {
  if (ctx.final) {
    ctx.emit(0, ctx.steps, root(ctx, 0, low), vel);
    return;
  }
  const beats = ctx.steps / 4;
  let prev = root(ctx, 0, low);
  for (let b = 0; b < beats; b++) {
    const step = b * 4;
    const chord = ctx.chordAt(step);
    let pitch: number;
    if (b === 0 || (ctx.meter.split && step === ctx.meter.split && chord !== ctx.chordAt(step - 1))) pitch = root(ctx, step, low);
    else if (b === beats - 1) pitch = approach(ctx, prev, low);
    else {
      const options = ladder(ctx, chord, low, low + 16).filter((p) => p !== prev);
      const scaleStep = fit(ctx.pitch(chord.root + (b % 2 ? 2 : 4), chord), low, low + 16);
      pitch = ctx.rng.chance(0.3) ? scaleStep : options.reduce((a, c) => (Math.abs(c - prev) < Math.abs(a - prev) ? c : a), options[0] ?? prev);
    }
    ctx.emit(step, 3.6, pitch, vel * (b % 2 ? 0.8 : 1));
    prev = pitch;
  }
}

/**
 * Drum grid: one string per instrument (General MIDI numbers), one character per 16th.
 * x = accent, o = normal, - = ghost, . = rest.
 */
export function drums(ctx: BarContext, grid: Readonly<Record<number, string>>, vel: number): void {
  if (ctx.final) {
    ctx.emit(0, 4, 36, vel);
    ctx.emit(0, ctx.steps, 49, vel * 0.7);
    return;
  }
  for (const [note, line] of Object.entries(grid)) {
    for (let step = 0; step < ctx.steps; step++) {
      const c = line[step];
      if (c === '.' || c === undefined) continue;
      ctx.emit(step, 1, Number(note), vel * (c === 'x' ? 1 : c === 'o' ? 0.72 : 0.42));
    }
  }
}

/** A short snare run over the last beat of a 16-step bar, to lead into the next phrase. */
export const FILL: Readonly<Record<number, string>> = { 38: '............o-ox', 36: 'x...............' };

/** Play the melody as written, with an articulation factor. */
export function lead(ctx: BarContext, vel: number, legato = 0.92, octave = 0): void {
  for (const n of ctx.melody) {
    const strong = n.step === 0 ? 1 : ctx.meter.pulses.includes(n.step) ? 0.9 : 0.8;
    const chord = ctx.chordAt(n.step);
    const pitch = (n.pitch ?? ctx.pitch(n.degree, chord)) + 12 * octave;
    ctx.emit(n.step, n.len * legato, pitch, vel * strong, n.slide);
  }
}

/** Shadow the melody a third (or the next chord tone) below. */
export function harmony(ctx: BarContext, vel: number, legato = 0.9, octave = 0): void {
  for (const n of ctx.melody) {
    if (n.len < 2) continue;
    const chord = ctx.chordAt(n.step);
    let pitch: number;
    if (n.pitch !== undefined) {
      const below = ladder(ctx, chord, n.pitch - 9, n.pitch - 3);
      if (!below.length) continue;
      pitch = below[below.length - 1];
    } else pitch = ctx.pitch(harmonyBelow(n.degree, chord), chord);
    ctx.emit(n.step, n.len * legato, pitch + 12 * octave, vel);
  }
}

/** How far through its phrase a step of this bar lies, 0..1: for swells that span an intro or an outro. */
export function through(ctx: BarContext, step = 0): number {
  return (ctx.bar + step / ctx.steps) / ctx.bars;
}

/** Play a layer's part swelling from `floor` of its level to all of it over the phrase: a fade-in. */
export function fadeIn(play: (ctx: BarContext) => void, floor = 0.3): (ctx: BarContext) => void {
  return (ctx) => play({ ...ctx, emit: (step, len, pitch, vel, slide) => ctx.emit(step, len, pitch, vel * (floor + (1 - floor) * through(ctx, step)), slide) });
}

/**
 * `count` scale notes that walk up into `target` (down into it with `dir` -1) without sounding
 * it: a pickup. In the pentatonic styles the walk stays on the mode's five notes.
 */
export function leadIn(ctx: BarContext, target: number, count: number, dir = 1, pentatonic = false): number[] {
  const ladder = scale(ctx, target - 24, target + 24, pentatonic);
  let at = ladder.findIndex((p) => p >= target);
  if (at < 0) at = ladder.length;
  const from = dir > 0 ? at - count : ladder[at] === target ? at + 1 : at;
  const notes = ladder.slice(Math.max(0, from), Math.max(0, from) + count);
  return dir > 0 ? notes : notes.reverse();
}

/** Energy as a velocity multiplier. */
export function lift(ctx: BarContext): number {
  return 0.78 + 0.055 * ctx.energy;
}

/** A fast run through `notes` that lands on the last one at `end`, `rate` notes per 16th. */
export function run(ctx: BarContext, notes: readonly number[], end: number, rate: number, vel: number, ring = 2): void {
  const dt = 1 / rate;
  notes.forEach((p, i) => {
    const step = end - (notes.length - 1 - i) * dt;
    if (step < 0) return;
    ctx.emit(step, i === notes.length - 1 ? ring : dt * 3, p, vel * (0.55 + (0.45 * i) / Math.max(1, notes.length - 1)));
  });
}

/** Repeat a note quickly for `len` 16ths, swelling and fading, like a plucked tremolo. */
export function tremolo(ctx: BarContext, step: number, len: number, pitch: number, vel: number, rate = 2): void {
  const count = Math.max(2, Math.floor(len * rate));
  for (let i = 0; i < count; i++) {
    const shape = 0.65 + 0.35 * Math.min(1, (2 * i) / count) - (0.25 * Math.max(0, i - count * 0.7)) / count;
    ctx.emit(step + i / rate, 1 / rate + 0.1, pitch, vel * shape);
  }
}
