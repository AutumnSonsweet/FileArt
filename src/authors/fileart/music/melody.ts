/**
 * Themes and phrases. The bytes never become pitches directly: they choose among rhythm cells,
 * contours and harmonic plans that already work, and music-theory rules realize the choice.
 */

import type { Rng } from '../../../core/rng.ts';
import { type Chord, type Meter, bassDegree, chordDegrees, half, isChordTone, isStrong, nearestChordTone, snapTo } from './theory.ts';

/** Onsets and lengths in 16th steps inside one bar. At most eight notes. */
export type Cell = ReadonlyArray<readonly [start: number, len: number]>;

export interface Theme {
  rhythm: Cell;
  /** Degrees relative to the first note, one per note of the rhythm. */
  contour: number[];
  /** One chord per bar, or two per bar when there are twice as many as bars. */
  progression: Chord[];
  /** Degree the phrase starts near. */
  anchor: number;
  /** How far the second bar moves the motif. */
  sequence: number;
  form: 'sentence' | 'period';
  cadence: Cell;
}

export interface MelodyNote {
  /** Steps from the start of the phrase (or of the bar, once handed to a layer). */
  step: number;
  len: number;
  degree: number;
  /** A fixed MIDI pitch, for melodies written outside the scale (the blues). */
  pitch?: number;
  slide?: number;
  /** Which line of a polyphonic writer the note belongs to; absent for a single melody. */
  voice?: number;
}

export type Ending = 'half' | 'full' | 'hold';
export type Variation = 'plain' | 'sparse' | 'ornament' | 'repeat' | 'diminution';

/** Melodic shapes that sing well; index 0 is the plainest. */
export const CONTOURS: readonly number[][] = [
  [0, 1, 2, 1, 0, -1, 0, 2],
  [0, 2, 1, 0, -1, 0, 1, 2],
  [0, -1, 0, 2, 4, 2, 1, 0],
  [0, 0, 1, 2, 2, 1, 0, -1],
  [0, 2, 4, 3, 2, 1, 2, 0],
  [0, 1, 0, -2, -1, 0, 1, 3],
  [0, -2, -1, 0, 1, 2, 4, 2],
  [0, 4, 3, 2, 1, 2, 0, -1],
  [0, 1, 2, 4, 2, 1, 0, 1],
  [0, 2, 0, 3, 2, 1, -1, 0],
  [0, -1, -2, 0, 2, 1, 0, 2],
  [0, 3, 2, 0, 1, 2, 3, 4],
  [0, 1, 3, 2, 1, 0, -1, 0],
  [0, 0, -1, 1, 2, 3, 2, 1],
  [0, 2, 3, 4, 3, 1, 2, 0],
  [0, -1, 1, 0, 2, 1, 3, 2],
];

/** Cadence rhythms for 16-step and 12-step bars. */
export const CADENCES_16: readonly Cell[] = [
  [[0, 4], [4, 4], [8, 8]],
  [[0, 2], [2, 2], [4, 4], [8, 8]],
  [[0, 6], [6, 2], [8, 8]],
  [[0, 4], [4, 2], [6, 2], [8, 8]],
  [[0, 8], [8, 8]],
];
export const CADENCES_12: readonly Cell[] = [
  [[0, 4], [4, 8]],
  [[0, 2], [2, 2], [4, 8]],
  [[0, 6], [6, 6]],
  [[0, 3], [3, 1], [4, 8]],
  [[0, 12]],
];

export type ChordAt = (bar: number, step: number) => Chord;

const mod7 = (n: number) => ((n % 7) + 7) % 7;

function sign(x: number): number {
  return x > 0 ? 1 : x < 0 ? -1 : 1;
}

/** Sort notes and trim overlaps so the line is strictly monophonic. */
export function tidy(notes: MelodyNote[]): MelodyNote[] {
  notes.sort((a, b) => a.step - b.step);
  const out: MelodyNote[] = [];
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    const next = notes[i + 1];
    const len = next ? Math.min(n.len, next.step - n.step) : n.len;
    if (len > 0) out.push({ ...n, len });
  }
  return out;
}

interface Frame {
  meter: Meter;
  chordAt: ChordAt;
}

/** One statement of the motif in `bar`, starting near `anchor`. */
function motif(theme: Theme, cells: Cell, bar: number, anchor: number, f: Frame, offset = 0): MelodyNote[] {
  const first = nearestChordTone(anchor, f.chordAt(bar, cells[0][0]));
  return cells.map(([start, len], i) => {
    const rel = theme.contour[i % theme.contour.length] + offset;
    let degree = first + rel;
    if (isStrong(f.meter, start) && i > 0) degree = nearestChordTone(degree, f.chordAt(bar, start), sign(rel));
    return { step: bar * f.meter.steps + start, len, degree };
  });
}

/** Two quick statements of the motif's first half, rising: the classical continuation. */
function continuation(theme: Theme, bar: number, anchor: number, f: Frame): MelodyNote[] {
  const mid = half(f.meter);
  const first = theme.rhythm.filter(([s]) => s < mid);
  if (first.length < 2) return motif(theme, theme.rhythm, bar, anchor + 1, f);
  const second = first.filter(([s]) => s + mid < f.meter.steps).map(([s, l]) => [s + mid, Math.min(l, f.meter.steps - s - mid)] as const);
  return [...motif(theme, first, bar, anchor, f), ...motif(theme, second, bar, anchor + 1, f)];
}

/**
 * Step toward a goal tone: the last note lands on it, the others approach stepwise from the
 * side whose first note is a chord tone on the downbeat, nearest the previous note.
 */
function cadence(theme: Theme, bar: number, from: number, goal: number, hold: boolean, f: Frame): MelodyNote[] {
  const steps = f.meter.steps;
  const last = theme.cadence[theme.cadence.length - 1];
  const cells = hold ? [...theme.cadence.slice(0, -1), [last[0], 2 * steps - last[0]] as const] : theme.cadence;
  const n = cells.length;
  const cost = (side: number) => {
    const first = goal + side * (n - 1);
    return (isChordTone(first, f.chordAt(bar, cells[0][0])) ? 0 : 2) + Math.abs(first - from) * 0.3;
  };
  const side = cost(1) <= cost(-1) ? 1 : -1;
  return cells.map(([start, len], i) => ({ step: bar * steps + start, len, degree: goal + side * (n - 1 - i) }));
}

/** The chord tone of `chord` nearest `target`, searching up to an octave away. */
function goalTone(target: number, chord: Chord): number {
  return isChordTone(target, chord) ? target : nearestChordTone(target, chord, -1);
}

/** Realize a four-bar phrase as a sentence or a period. */
export function phrase(theme: Theme, meter: Meter, chordAt: ChordAt, ending: Ending, lift = 0): MelodyNote[] {
  const f: Frame = { meter, chordAt };
  const a = theme.anchor + lift;
  const notes: MelodyNote[] = [];
  const lastChord = chordAt(3, half(meter));
  const target = ending === 'half' ? goalTone(4, lastChord) : goalTone(a >= 5 ? 7 : 0, lastChord);
  if (theme.form === 'sentence') {
    notes.push(...motif(theme, theme.rhythm, 0, a, f));
    notes.push(...motif(theme, theme.rhythm, 1, a + theme.sequence, f));
    notes.push(...continuation(theme, 2, a + theme.sequence + 1, f));
  } else {
    const mid = half(meter);
    notes.push(...motif(theme, theme.rhythm, 0, a, f));
    const first = theme.rhythm.filter(([s]) => s < mid);
    notes.push(...motif(theme, first.length ? first : theme.rhythm.slice(0, 1), 1, a, f));
    notes.push({ step: meter.steps + mid, len: meter.steps - mid, degree: goalTone(a >= 3 ? 4 : 1, chordAt(1, mid)) });
    notes.push(...motif(theme, theme.rhythm, 2, a, f));
  }
  const before = smooth(tidy(notes), f);
  const from = before.length ? before[before.length - 1].degree : target;
  // Close in the octave the line is already in.
  const cost = (t: number) => Math.abs(t - from) + (t > from ? 0.5 : 0);
  const goal = [target - 7, target, target + 7].reduce((b, t) => (cost(t) < cost(b) ? t : b), target);
  const all = tidy([...before, ...cadence(theme, 3, from, goal, ending === 'hold', f)]);
  // The note before the cadence could only be checked once the cadence was written.
  if (before.length > 1) resolve(all, before.length - 1, f);
  return all;
}

/**
 * A dissonance at `i` must be approached or left by step; unaccented, it must move on by step or
 * be an escape tone (in by step, out by a leap back); accented, it must resolve by step. Anything
 * else becomes the nearest chord tone.
 */
function resolve(out: MelodyNote[], i: number, f: Frame): void {
  const [p, n, q] = [out[i - 1], out[i], out[i + 1]];
  const steps = f.meter.steps;
  const chord = f.chordAt(Math.floor(n.step / steps), n.step % steps);
  if (!p || !q || isChordTone(n.degree, chord)) return;
  const stepIn = Math.abs(n.degree - p.degree) <= 1;
  const stepOut = Math.abs(q.degree - n.degree) <= 1;
  const escape = stepIn && Math.sign(q.degree - n.degree) === -Math.sign(n.degree - p.degree);
  const bad = f.meter.pulses.includes(n.step % steps) ? !stepOut || (!stepIn && n.len > 4) : !stepOut && !escape;
  if (bad) n.degree = nearestChordTone(n.degree, chord, sign(n.degree - p.degree));
}

/**
 * Voice-leading on a plain phrase: no leap wider than a sixth, every dissonance approached or
 * left by step (an accented one resolving by step), and a leap of a fourth or more turned back.
 */
/**
 * Octave to octave or fifth to fifth above the bass across a chord change moves in parallel
 * with it: take the new chord's third instead, when it lies near.
 */
export function outerParallels(out: MelodyNote[], f: Frame): void {
  const steps = f.meter.steps;
  const chordOf = (n: MelodyNote) => f.chordAt(Math.floor(n.step / steps), n.step % steps);
  for (let i = 1; i < out.length; i++) {
    const [p, n] = [out[i - 1], out[i]];
    const [cp, cn] = [chordOf(p), chordOf(n)];
    if (n.pitch !== undefined || bassDegree(cp) === bassDegree(cn) || n.degree === p.degree || !isStrong(f.meter, n.step % steps)) continue;
    const pos = mod7(n.degree - bassDegree(cn));
    if ((pos === 0 || pos === 4) && pos === mod7(p.degree - bassDegree(cp))) {
      // After a leap into `p`, the new note may not carry on the same way.
      const pp = out[i - 2];
      const leap = pp && Math.abs(p.degree - pp.degree) >= 3 ? sign(p.degree - pp.degree) : 0;
      const near = [cn.root, cn.root + 2, cn.root + 4]
        .flatMap((d) => [-7, 0, 7].map((o) => d + o + 7 * Math.round((n.degree - d) / 7)))
        .filter((d) => mod7(d - bassDegree(cn)) !== pos && Math.abs(d - p.degree) <= 4 && sign(d - p.degree) !== leap)
        .sort((a, b) => Math.abs(a - n.degree) - Math.abs(b - n.degree));
      if (near.length) n.degree = near[0];
    }
  }
}

export function smooth(notes: MelodyNote[], f: Frame): MelodyNote[] {
  const out = notes.map((n) => ({ ...n }));
  const steps = f.meter.steps;
  const chordOf = (n: MelodyNote) => f.chordAt(Math.floor(n.step / steps), n.step % steps);
  const accented = (n: MelodyNote) => f.meter.pulses.includes(n.step % steps);
  const octaves = () => {
    for (let i = 1; i < out.length; i++) {
      const [p, n] = [out[i - 1], out[i]];
      while (n.degree - p.degree > 5) n.degree -= 7;
      while (p.degree - n.degree > 5) n.degree += 7;
    }
  };
  octaves();
  outerParallels(out, f);
  for (let i = 1; i + 1 < out.length; i++) resolve(out, i, f);
  for (let i = 1; i + 1 < out.length; i++) {
    const leap = out[i].degree - out[i - 1].degree;
    const q = out[i + 1];
    const onward = q.degree - out[i].degree;
    if (Math.abs(leap) < 3 || onward === 0 || Math.sign(onward) !== Math.sign(leap)) continue;
    const back = out[i].degree - Math.sign(leap);
    const chord = chordOf(q);
    q.degree = isChordTone(back, chord) || !accented(q) ? back : nearestChordTone(back, chord, -Math.sign(leap));
  }
  octaves();
  return out;
}

/**
 * Vary one bar of a phrase. Notes outside the bar are never touched. With `sure`, an ornament
 * is added wherever one fits instead of most of the time.
 */
export function vary(notes: MelodyNote[], bar: number, meter: Meter, kind: Variation, amount: number, rng: Rng, sure = false): MelodyNote[] {
  if (kind === 'plain' || amount <= 0) return notes;
  const lo = bar * meter.steps;
  const inBar = (n: MelodyNote) => n.step >= lo && n.step < lo + meter.steps;
  const out: MelodyNote[] = [];
  let budget = amount;
  const sorted = tidy(notes.slice());
  sorted.forEach((n, i) => {
    const next = sorted[i + 1];
    if (!inBar(n) || budget <= 0) {
      out.push(n);
      return;
    }
    const toward = next ? sign(next.degree - n.degree) : -1;
    const prior = sorted[i - 1];
    const leapt = prior && Math.abs(n.degree - prior.degree) >= 3 ? sign(n.degree - prior.degree) : 0;
    switch (kind) {
      case 'sparse':
        if (n.len <= 2 && !isStrong(meter, n.step - lo) && rng.chance(0.6)) {
          budget--;
          return;
        }
        break;
      case 'ornament':
        if (n.len >= 4 && next && (sure || rng.chance(0.7))) {
          const gap = next.degree - n.degree;
          // A passing tone across a third or more, an upper neighbour before a repeated note,
          // and an anticipation before a step, so the added note always moves on by step.
          // After a leap the added note turns back, or there is none.
          if (leapt && gap !== 0 && toward === leapt) break;
          const passing = Math.abs(gap) >= 2 ? n.degree + toward : gap === 0 ? n.degree + (leapt ? -leapt : 1) : next.degree;
          out.push({ ...n, len: n.len - 2 }, { step: n.step + n.len - 2, len: 2, degree: passing });
          budget--;
          return;
        }
        break;
      case 'repeat':
        if (n.len >= 4 && n.len % 2 === 0 && rng.chance(0.6)) {
          for (let s = 0; s < n.len; s += 2) out.push({ step: n.step + s, len: 2, degree: n.degree });
          budget--;
          return;
        }
        break;
      case 'diminution':
        if (n.len >= 4 && rng.chance(0.75)) {
          const h = n.len / 2;
          out.push({ ...n, len: h }, { step: n.step + h, len: n.len - h, degree: n.degree + toward });
          budget--;
          return;
        }
        break;
    }
    out.push(n);
  });
  return tidy(out);
}

/** Keep a melody inside a scale subset (a pentatonic mode, say), leaning the way the line moves. */
export function snapMelody(notes: MelodyNote[], allowed: readonly number[]): MelodyNote[] {
  return notes.map((n, i) => {
    const prev = notes[i - 1];
    const lean = prev ? sign(n.degree - prev.degree) : 1;
    return { ...n, degree: snapTo(n.degree, allowed, lean) };
  });
}

/** A chord's tones as degrees, for layers that harmonize the melody. */
export function harmonyBelow(degree: number, chord: Chord): number {
  const tones = chordDegrees(chord);
  for (let d = degree - 2; d > degree - 7; d--) {
    if (tones.some((t) => (((t - d) % 7) + 7) % 7 === 0)) return d;
  }
  return degree - 2;
}

/**
 * Progressive variation, as in a chaconne: the plain phrase is dressed more as the piece builds.
 * Level 1 fills leaps with passing tones, 2 adds neighbours and anticipations, 3 breaks long
 * notes into running sixteenths. Every added note moves on by step, the fourth bar of each half
 * keeps its cadence plain, and the choice of notes comes from `rng`, never from a bar's bytes.
 */
export function elaborate(notes: MelodyNote[], meter: Meter, level: number, rng: Rng): MelodyNote[] {
  if (level <= 0) return notes;
  const sorted = tidy(notes.slice());
  const out: MelodyNote[] = [];
  sorted.forEach((n, i) => {
    const next = sorted[i + 1];
    const bar = Math.floor(n.step / meter.steps);
    if (!next || bar % 4 === 3 || n.pitch !== undefined || n.len < 4 || next.step !== n.step + n.len) {
      out.push(n);
      return;
    }
    const gap = next.degree - n.degree;
    const dir = sign(gap) || 1;
    // After a leap the line turns back: no added note may carry on the leap's way.
    const before = out[out.length - 1];
    const leap = before && Math.abs(n.degree - before.degree) >= 3 ? sign(n.degree - before.degree) : 0;
    const neighbour = leap ? -leap : 1;
    // Added notes stay off the strong beats, where the line must sound the chord.
    const weak = (from: number) => {
      for (let st = from; st < n.step + n.len; st++) if (isStrong(meter, st % meter.steps)) return false;
      return true;
    };
    if (level >= 3 && n.len % 4 === 0 && weak(n.step + n.len - 3) && rng.chance(0.5)) {
      // Four sixteenths: a scale run when the next note is far, a turn around it when near.
      const head = n.len - 4;
      if (leap && (Math.abs(gap) >= 4 ? dir === leap : false)) {
        out.push(n);
        return;
      }
      const run = Math.abs(gap) >= 4 ? [0, dir, 2 * dir, 3 * dir] : (leap ? leap < 0 : gap >= 0) ? [0, -1, 0, 1] : [0, 1, 0, -1];
      if (head) out.push({ ...n, len: head });
      run.forEach((d, k) => out.push({ step: n.step + head + k, len: 1, degree: n.degree + d }));
      return;
    }
    if (!weak(n.step + n.len - 2)) {
      out.push(n);
      return;
    }
    if (Math.abs(gap) >= 2 && dir !== leap && rng.chance(0.45 + 0.15 * level)) {
      out.push({ ...n, len: n.len - 2 }, { step: n.step + n.len - 2, len: 2, degree: n.degree + dir });
      return;
    }
    if (level >= 2 && (gap === 0 || dir !== leap) && rng.chance(0.5)) {
      // A neighbour before a repeated note, or an anticipation of the next.
      out.push({ ...n, len: n.len - 2 }, { step: n.step + n.len - 2, len: 2, degree: gap === 0 ? n.degree + neighbour : next.degree });
      return;
    }
    out.push(n);
  });
  return tidy(out);
}

/** Elaboration level for body phrase `index` of `count`: plain at first, most near 70 %, easing toward the end. */
export function arcLevel(index: number, count: number, max: number): number {
  if (max <= 0 || index <= 0 || count < 2) return 0;
  const pos = index / (count - 1);
  const shape = pos < 0.7 ? pos / 0.7 : 1 - ((pos - 0.7) / 0.3) * 0.6;
  return Math.round(max * shape);
}

/**
 * No melodic tritone or augmented second between neighbouring notes. The later note moves to
 * the nearest degree that sounds well on both sides (a chord tone on a strong beat), or the
 * earlier one when only it may change. With `only`, notes outside that bar are left alone.
 */
export function fixTritones(
  notes: MelodyNote[], meter: Meter, chordAt: ChordAt, pitchOf: (degree: number, chord: Chord) => number, only = -1,
): MelodyNote[] {
  const out = notes.map((n) => ({ ...n }));
  const steps = meter.steps;
  const chordOf = (n: MelodyNote) => chordAt(Math.floor(n.step / steps), n.step % steps);
  const p = (n: MelodyNote, d = n.degree) => n.pitch ?? pitchOf(d, chordOf(n));
  const bad = (a: MelodyNote, da: number, b: MelodyNote, db: number) => {
    const iv = Math.abs(p(b, db) - p(a, da));
    return iv % 12 === 6 || (iv === 3 && Math.abs(db - da) === 1);
  };
  const may = (n: MelodyNote) => n.pitch === undefined && (only < 0 || Math.floor(n.step / steps) === only);
  for (let i = 1; i < out.length; i++) {
    const [a, b] = [out[i - 1], out[i]];
    if (a.pitch !== undefined || b.pitch !== undefined || !bad(a, a.degree, b, b.degree)) continue;
    const [move, other, before] = may(b) ? [b, a, true] : may(a) ? [a, b, false] : [null, null, false];
    if (!move || !other) continue;
    const beside = before ? out[i + 1] : out[i - 2];
    const strong = isStrong(meter, move.step % steps);
    let best = move.degree;
    let cost = Infinity;
    for (const d of [-1, 1, -2, 2]) {
      const deg = move.degree + d;
      const [x, dx, y, dy] = before ? [other, other.degree, move, deg] : [move, deg, other, other.degree];
      if (bad(x, dx, y, dy) || (beside && (before ? bad(move, deg, beside, beside.degree) : bad(beside, beside.degree, move, deg)))) continue;
      const c = Math.abs(d) + (isChordTone(deg, chordOf(move)) ? 0 : strong ? 3 : 0.5);
      if (c < cost) [best, cost] = [deg, c];
    }
    move.degree = best;
  }
  return out;
}
