/** Harmony in scale-degree space. Degree 0 is the tonic; 7 is the tonic an octave up. */

import { L } from '../../../core/lang.ts';
import type { Localized } from '../../../core/types.ts';

export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
} as const;

export type Mode = keyof typeof MODES;

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const MODE_NAMES: Record<Mode, Localized> = {
  major: L('大调', 'major'),
  minor: L('小调', 'minor'),
  dorian: L('多利亚调式', 'Dorian'),
  mixolydian: L('混合利底亚调式', 'Mixolydian'),
  lydian: L('利底亚调式', 'Lydian'),
};

/** The five-note scales of Chinese music, as degree subsets of the mode they sit in. */
export const PENTATONIC: Readonly<Record<Mode, readonly number[]>> = {
  major: [0, 1, 2, 4, 5], // 宫 gong
  mixolydian: [0, 1, 3, 4, 5], // 徵 zhi
  dorian: [0, 1, 3, 4, 6], // 商 shang
  minor: [0, 2, 3, 4, 6], // 羽 yu
  lydian: [0, 1, 2, 4, 5],
};

const PENTATONIC_NAMES: Record<Mode, Localized> = {
  major: L('宫调式', 'gong mode'),
  mixolydian: L('徵调式', 'zhi mode'),
  dorian: L('商调式', 'shang mode'),
  minor: L('羽调式', 'yu mode'),
  lydian: L('宫调式', 'gong mode'),
};

export interface Chord {
  /** Scale degree of the root, 0..6. */
  root: number;
  /** 3 = triad, 4 = seventh, 5 = ninth. */
  size: 3 | 4 | 5;
  /** Replace the third with the second or fourth. */
  sus: 0 | 2 | 4;
  /** Raise the seventh degree inside this chord (major V in minor keys). */
  raise: boolean;
  /** Dominant quality whatever the mode: major third, perfect fifth, minor seventh, major ninth. */
  dom: boolean;
  /** Root a semitone below the degree, with a major third and fifth: bII, bIII, bVI, bVII. */
  flat?: boolean;
  /** 1 = the third in the bass (I6), 2 = the fifth (I64). */
  inv?: 0 | 1 | 2;
}

export const mod = (n: number, m: number): number => ((n % m) + m) % m;

export class Key {
  readonly tonic: number;
  readonly mode: Mode;
  /** MIDI note of the tonic near middle C, between F#3 and F4. */
  readonly base: number;

  constructor(tonic: number, mode: Mode) {
    this.tonic = tonic;
    this.mode = mode;
    this.base = 60 + (tonic >= 6 ? tonic - 12 : tonic);
  }

  get name(): Localized {
    const mode = MODE_NAMES[this.mode];
    return L(`${NAMES[this.tonic]} ${mode.zh}`, `${NAMES[this.tonic]} ${mode.en}`);
  }

  /** The tonic with a style's own name for the mode, e.g. "E♭ blues". */
  named(label: Localized): Localized {
    return L(`${NAMES[this.tonic]} ${label.zh}`, `${NAMES[this.tonic]} ${label.en}`);
  }

  /** The key named as a pentatonic mode. */
  get pentatonicName(): Localized {
    const mode = PENTATONIC_NAMES[this.mode];
    return L(`${NAMES[this.tonic]} ${mode.zh}`, `${NAMES[this.tonic]} ${mode.en}`);
  }

  /**
   * MIDI pitch of a degree. Inside a raised chord the seventh degree is sharpened; inside a
   * dominant chord the chord's third, fifth, seventh and ninth take their dominant spelling.
   */
  pitch(degree: number, chord?: Chord): number {
    const octave = Math.floor(degree / 7);
    const step = degree - octave * 7;
    const scale = MODES[this.mode];
    let p = this.base + 12 * octave + scale[step];
    if (chord?.raise && step === 6 && scale[6] === 10) p += 1;
    if (chord?.dom || chord?.flat) {
      const want = (chord.dom ? DOMINANT : MAJOR)[mod(degree - chord.root, 7)];
      if (want !== undefined) {
        const target = mod(this.base + MODES[this.mode][mod(chord.root, 7)] - (chord.flat ? 1 : 0) + want, 12);
        for (const d of [1, -1, 2, -2]) {
          if (mod(p, 12) === target) break;
          if (mod(p + d, 12) === target) p += d;
        }
      }
    }
    return p;
  }
}

/** Semitones above the root for each chord member of a dominant chord, by degree distance. */
const DOMINANT: Readonly<Record<number, number>> = { 0: 0, 1: 2, 2: 4, 4: 7, 6: 10 };
/** The same for a major chord on a lowered root, with a major seventh. */
const MAJOR: Readonly<Record<number, number>> = { 0: 0, 1: 2, 2: 4, 4: 7, 6: 11 };

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];

/**
 * Parse "I V^7 vi IVsus2 *II7 *bII7 ii6 I64" into chords. `^` raises the leading tone; a leading
 * `*` makes the chord a dominant seventh (or ninth) whatever the mode; `b` lowers the root a
 * semitone and makes the chord major (a tritone substitute when it is also `*`). A trailing 6
 * puts the third in the bass, 64 the fifth.
 */
export function progression(text: string): Chord[] {
  return text.trim().split(/\s+/).map((token) => {
    const m = /^(\*?)(b?)([ivIV]+)(\^?)(7|9)?(sus[24])?(64|6)?$/.exec(token);
    const root = m ? ROMAN.indexOf(m[3].toLowerCase()) : -1;
    if (!m || root < 0) throw new Error(`Bad chord symbol: ${token}`);
    const chord: Chord = {
      root,
      size: m[5] === '9' ? 5 : m[5] === '7' ? 4 : 3,
      sus: m[6] === 'sus2' ? 2 : m[6] === 'sus4' ? 4 : 0,
      raise: m[4] === '^',
      dom: m[1] === '*',
    };
    if (m[2]) chord.flat = true;
    if (m[7]) chord.inv = m[7] === '64' ? 2 : 1;
    return chord;
  });
}

/**
 * Keep a progression consonant in any mode: a chord whose triad is diminished in `mode`
 * becomes the chord a third below (vii becomes V, as a dominant without its root would).
 */
export function inMode(chord: Chord, mode: Mode): Chord {
  if (chord.dom || chord.raise || chord.sus || chord.flat) return chord;
  const scale = MODES[mode];
  const fifth = mod(scale[mod(chord.root + 4, 7)] - scale[mod(chord.root, 7)], 12);
  if (fifth !== 6) return chord;
  // A first inversion keeps its bass: ii°6 becomes iv, vii°6 becomes ii.
  if (chord.inv === 1) return { ...chord, root: mod(chord.root + 2, 7), inv: 0 };
  return { ...chord, root: mod(chord.root - 2, 7) };
}

/** Scale degree in the bass: the root, or the third or fifth of an inverted chord. */
export function bassDegree(chord: Chord): number {
  return chord.root + 2 * (chord.inv ?? 0);
}

/** Chord tones as degrees above the root, lowest first. */
export function chordDegrees(chord: Chord): number[] {
  const third = chord.sus === 2 ? 1 : chord.sus === 4 ? 3 : 2;
  const out = [chord.root, chord.root + third, chord.root + 4];
  if (chord.size >= 4) out.push(chord.root + 6);
  if (chord.size >= 5) out.push(chord.root + 8);
  return out;
}

export function isChordTone(degree: number, chord: Chord): boolean {
  const rel = mod(degree - chord.root, 7);
  return chordDegrees(chord).some((d) => mod(d - chord.root, 7) === rel);
}

/** The chord tone nearest to `degree`; ties go in `lean` direction. */
export function nearestChordTone(degree: number, chord: Chord, lean = 1): number {
  for (let d = 0; d < 7; d++) {
    const a = degree + d * lean;
    const b = degree - d * lean;
    if (isChordTone(a, chord)) return a;
    if (isChordTone(b, chord)) return b;
  }
  return degree;
}

/** The degree nearest to `degree` whose scale step is in `allowed`; ties go in `lean` direction. */
export function snapTo(degree: number, allowed: readonly number[], lean = 1): number {
  for (let d = 0; d < 7; d++) {
    if (allowed.includes(mod(degree + d * lean, 7))) return degree + d * lean;
    if (allowed.includes(mod(degree - d * lean, 7))) return degree - d * lean;
  }
  return degree;
}

function movement(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
    return Math.abs(mean(a) - mean(b)) * a.length;
  }
  let cost = 0;
  for (let i = 0; i < a.length; i++) cost += Math.abs(a[i] - b[i]);
  return cost;
}

/**
 * Place chord pitches in [low, high] as a close voicing, choosing the inversion that moves
 * least from the previous voicing (or sits nearest the middle of the range).
 */
export function voice(pitches: number[], prev: number[] | null, low: number, high: number): number[] {
  const pcs = pitches.map((p) => mod(p, 12));
  const centre = (low + high) / 2;
  let best: number[] | null = null;
  let bestCost = Infinity;
  for (let r = 0; r < pcs.length; r++) {
    const order = pcs.slice(r).concat(pcs.slice(0, r));
    for (let base = low; base <= high; base++) {
      if (base % 12 !== order[0]) continue;
      const v = [base];
      for (const pc of order.slice(1)) {
        let p = v[v.length - 1] + 1;
        while (p % 12 !== pc) p++;
        v.push(p);
      }
      if (v[v.length - 1] > high) continue;
      const mean = v.reduce((s, x) => s + x, 0) / v.length;
      const cost = (prev ? movement(v, prev) : 0) + Math.abs(mean - centre) * 0.35;
      if (cost < bestCost) {
        bestCost = cost;
        best = v;
      }
    }
  }
  if (best) return best;
  const v = [low + mod(pcs[0] - low, 12)];
  for (const pc of pcs.slice(1)) {
    let p = v[v.length - 1] + 1;
    while (p % 12 !== pc) p++;
    v.push(p);
  }
  return v;
}

/** Move `pitch` by octaves into [low, high] when possible. */
export function fit(pitch: number, low: number, high: number): number {
  while (pitch < low) pitch += 12;
  while (pitch > high && pitch - 12 >= low) pitch -= 12;
  return pitch;
}

/* ------------------------------------------------------------------ meter */

export interface Meter {
  /** 16th-note steps in a bar. A beat is always four steps (a quarter note). */
  steps: number;
  /** Steps that carry a pulse; the first is the downbeat. */
  pulses: readonly number[];
  /** Step where a second chord may enter, or 0 for one chord a bar. */
  split: number;
  signature: readonly [number, number];
}

export const METERS = {
  '4/4': { steps: 16, pulses: [0, 4, 8, 12], split: 8, signature: [4, 4] },
  '3/4': { steps: 12, pulses: [0, 4, 8], split: 0, signature: [3, 4] },
  '6/8': { steps: 12, pulses: [0, 6], split: 6, signature: [6, 8] },
} as const satisfies Record<string, Meter>;

/** Where the bar divides in two, for motifs that work in halves. */
export function half(meter: Meter): number {
  return meter.split || meter.steps / 2;
}

/** A downbeat or the bar's middle pulse: where a melody should sit on a chord tone. */
export function isStrong(meter: Meter, step: number): boolean {
  return step === 0 || (meter.split > 0 && step === meter.split);
}
