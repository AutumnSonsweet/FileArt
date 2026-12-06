/**
 * Claude Opus 5.5, music: a passacaglia for a small night ensemble.
 *
 * A ground bass of eight bars in 3/4 repeats from the first bar to the last, and everything
 * else is a variation on it, the way a slide holds one plan of symmetry and endless shells.
 * The cello states the ground alone; then each variation lays a new texture over it: a harp
 * alone, a song for violin, a chorale, running divisions, glass, everyone. In the middle the
 * ground turns to the major, and the piece ends on a major chord.
 *
 * The file runs along the variations, one slice per bar. A bar's slice alone sets its rhythms,
 * its turns of melody, the shape of its arpeggios and how busy it is, so a one-byte edit changes
 * one bar. The ground, the key, the tempo and each variation's texture and melodic outline come
 * from the length and the first 32 bytes. A bigger file has more variations: about a minute for a
 * few bytes, nearly eight minutes at 10 MB.
 */

import { region, slices } from '../../core/bytes.ts';
import { clamp, dlog2 } from '../../core/dmath.ts';
import { L } from '../../core/lang.ts';
import { Rng, hashRange, mix } from '../../core/rng.ts';
import type { Localized, Patch, Reader, Score, Track } from '../../core/types.ts';

/* --------------------------------------------------------------- harmony */

/** A chord over the ground: the bass and the chord tones, in semitones from the tonic. */
interface Chord {
  bass: number;
  tones: readonly number[];
}

const ch = (bass: number, ...tones: number[]): Chord => ({ bass, tones });

/** Each ground in the minor and as it turns to the major. Every ground ends on the dominant. */
const GROUNDS: ReadonlyArray<{ minor: readonly Chord[]; major: readonly Chord[] }> = [
  {
    // A descending lament.
    minor: [ch(0, 0, 3, 7), ch(-2, 7, 10, 2), ch(-4, 8, 0, 3), ch(-5, 7, 11, 2), ch(-7, 5, 8, 0), ch(-9, 0, 3, 7), ch(-7, 5, 8, 0, 2), ch(-5, 7, 11, 2)],
    major: [ch(0, 0, 4, 7), ch(-1, 7, 11, 2), ch(-3, 9, 0, 4), ch(-5, 7, 11, 2), ch(-7, 5, 9, 0), ch(-8, 0, 4, 7), ch(-7, 5, 9, 0, 2), ch(-5, 7, 11, 2)],
  },
  {
    // The chromatic lament.
    minor: [ch(0, 0, 3, 7), ch(-1, 7, 11, 2), ch(-2, 0, 3, 7), ch(-3, 5, 9, 0), ch(-4, 5, 8, 0), ch(-5, 7, 11, 2), ch(-7, 5, 8, 0), ch(-5, 7, 11, 2, 5)],
    major: [ch(0, 0, 4, 7), ch(-1, 7, 11, 2), ch(-2, 0, 4, 7, 10), ch(-3, 5, 9, 0), ch(-4, 5, 8, 0), ch(-5, 7, 11, 2), ch(-7, 5, 9, 0), ch(-5, 7, 11, 2, 5)],
  },
  {
    // Down the circle of fifths.
    minor: [ch(0, 0, 3, 7), ch(-7, 5, 8, 0), ch(-2, 10, 2, 5), ch(-9, 3, 7, 10), ch(-4, 8, 0, 3), ch(-10, 2, 5, 8), ch(-5, 7, 11, 2), ch(-5, 7, 11, 2, 5)],
    major: [ch(0, 0, 4, 7), ch(-7, 5, 9, 0), ch(-1, 11, 2, 5), ch(-8, 4, 7, 11), ch(-3, 9, 0, 4), ch(-10, 2, 5, 9), ch(-5, 7, 11, 2), ch(-5, 7, 11, 2, 5)],
  },
  {
    // A slow climb from the tonic.
    minor: [ch(0, 0, 3, 7), ch(2, 7, 11, 2, 5), ch(3, 0, 3, 7), ch(5, 5, 8, 0), ch(7, 7, 11, 2), ch(8, 8, 0, 3), ch(5, 2, 5, 8), ch(7, 7, 11, 2)],
    major: [ch(0, 0, 4, 7), ch(2, 7, 11, 2, 5), ch(4, 0, 4, 7), ch(5, 5, 9, 0), ch(7, 7, 11, 2), ch(9, 9, 0, 4), ch(5, 2, 5, 9), ch(7, 7, 11, 2)],
  },
];

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** The scale that sounds over a chord: the mode, bent to the chord's own tones. */
function scaleOver(chord: Chord, major: boolean): number[] {
  const s = (major ? MAJOR : MINOR).slice();
  const has = (pc: number) => chord.tones.some((t) => ((t % 12) + 12) % 12 === pc);
  if (!major && has(11)) s[6] = 11;
  if (!major && has(9)) s[5] = 9;
  if (major && has(8)) s[5] = 8;
  if (major && has(10)) s[6] = 10;
  return s;
}

const pcOf = (p: number) => ((p % 12) + 12) % 12;

/** The pitch nearest `around` whose class, counted from `tonic`, is in `pcs`; lower on a tie. */
function nearest(pcs: readonly number[], tonic: number, around: number): number {
  for (let d = 0; d < 12; d++) {
    if (pcs.includes(pcOf(around - d - tonic))) return around - d;
    if (pcs.includes(pcOf(around + d + 1 - tonic))) return around + d + 1;
  }
  return around;
}

/** Positions on a scale as one integer per step, so melodies can move by steps. */
function toStep(p: number, scale: readonly number[], tonic: number): number {
  const q = nearest(scale, tonic, p);
  const rel = q - tonic;
  const oct = Math.floor(rel / 12);
  return oct * 7 + scale.indexOf(pcOf(rel));
}

function fromStep(k: number, scale: readonly number[], tonic: number): number {
  const oct = Math.floor(k / 7);
  return tonic + 12 * oct + scale[k - 7 * oct];
}

/* ------------------------------------------------------------ instruments */

interface Voice {
  name: Localized;
  patch: Patch;
  gain: number;
  pan: number;
  reverb: number;
  echo: number;
}

const VOICES = {
  cello: {
    name: L('大提琴', 'Cello'),
    patch: { wave: 'saw', cutoff: 950, resonance: 0.6, filterEnv: 0.5, filterDecay: 0.6, attack: 0.14, decay: 0.8, sustain: 0.8, release: 0.45, vibrato: 0.1, vibratoRate: 5, vibratoDelay: 0.35, sampled: 'cello', gm: 42 },
    gain: 0.32, pan: 0.22, reverb: 0.32, echo: 0,
  },
  harp: {
    name: L('竖琴', 'Harp'),
    patch: { wave: 'pluck', brightness: 0.42, decay: 3.2, release: 0.9, sampled: 'harp', gm: 46 },
    gain: 0.62, pan: -0.42, reverb: 0.4, echo: 0.08,
  },
  violin: {
    name: L('小提琴', 'Violin'),
    patch: { wave: 'saw', cutoff: 2300, resonance: 0.55, filterEnv: 0.35, filterDecay: 0.4, attack: 0.07, decay: 0.5, sustain: 0.88, release: 0.3, vibrato: 0.17, vibratoRate: 5.6, vibratoDelay: 0.22, sampled: 'violin', gm: 40 },
    gain: 0.3, pan: -0.2, reverb: 0.4, echo: 0.05,
  },
  viola: {
    name: L('中提琴', 'Viola'),
    patch: { wave: 'saw', cutoff: 1500, resonance: 0.55, filterEnv: 0.3, filterDecay: 0.5, attack: 0.1, decay: 0.6, sustain: 0.85, release: 0.35, vibrato: 0.13, vibratoRate: 5.2, vibratoDelay: 0.3, sampled: 'viola', gm: 41 },
    gain: 0.3, pan: 0.12, reverb: 0.38, echo: 0,
  },
  flute: {
    name: L('长笛', 'Flute'),
    patch: { wave: 'flute', breath: 0.16, attack: 0.06, decay: 0.5, sustain: 0.85, release: 0.25, cutoff: 3800, vibrato: 0.1, vibratoRate: 4.8, vibratoDelay: 0.3, sampled: 'flute', gm: 73 },
    gain: 0.2, pan: 0.36, reverb: 0.45, echo: 0.1,
  },
  celesta: {
    name: L('钢片琴', 'Celesta'),
    patch: { wave: 'modal', partials: [[1, 1, 1], [2, 0.32, 1.8], [3, 0.1, 3], [4.16, 0.05, 5]], decay: 1.8, click: 0.06, brightness: 0.5, release: 0.8, sampled: 'celesta', gm: 8 },
    gain: 0.45, pan: 0.5, reverb: 0.6, echo: 0.25,
  },
  strings: {
    name: L('弦乐', 'Strings'),
    patch: { wave: 'supersaw', detune: 11, cutoff: 1250, resonance: 0.5, attack: 0.7, decay: 1.2, sustain: 0.85, release: 1.1, vibrato: 0.05, vibratoRate: 4.5, vibratoDelay: 0.5, sampled: 'strings', gm: 48 },
    gain: 0.15, pan: 0, reverb: 0.55, echo: 0,
  },
} satisfies Record<string, Voice>;

type Part = keyof typeof VOICES;
const ORDER: readonly Part[] = ['cello', 'harp', 'violin', 'viola', 'flute', 'celesta', 'strings'];

/* ----------------------------------------------------------------- plan */

/** The textures a variation may take, and the voices each needs. */
type Kind = 'harp' | 'song' | 'glass' | 'chorale' | 'divisions' | 'full';

const NEEDS: Record<Kind, number> = { harp: 2, song: 3, glass: 4, chorale: 5, divisions: 5, full: 6 };
/** Calm textures first; the arc of the piece picks among them by energy. */
const BY_ENERGY: readonly (readonly Kind[])[] = [
  ['harp', 'glass', 'chorale'],
  ['song', 'glass', 'chorale', 'harp'],
  ['song', 'divisions', 'chorale'],
  ['divisions', 'full', 'song', 'chorale'],
  ['full', 'divisions', 'song', 'glass'],
];

interface Variation {
  kind: Kind;
  major: boolean;
  energy: number;
  /** Melody targets on the nine downbeats from this variation's first bar to the next one's. */
  contour: number;
}

/** Seconds of music: about a minute for a few bytes, nearly eight minutes at 10 MB. */
export function targetSeconds(size: number): number {
  return Math.min(455, 46 + 25 * dlog2(1 + size / 64));
}

/** How many voices a file of this size may use. */
function budget(size: number): number {
  return size < 64 ? 3 : size < 1024 ? 4 : size < 16384 ? 5 : size < 262144 ? 6 : 7;
}

function arc(x: number): number {
  return x < 0.7 ? 0.25 + 0.75 * (x / 0.7) : 1 - 0.55 * ((x - 0.7) / 0.3);
}

function planVariations(count: number, voices: number, rng: Rng): Variation[] {
  const out: Variation[] = [];
  const m0 = count >= 5 ? Math.round(count * 0.45) : -1;
  const m1 = count >= 5 ? Math.max(m0 + 1, Math.round(count * 0.62)) : -1;
  let last: Kind | null = null;
  const used: Record<Kind, number> = { harp: 0, song: 0, glass: 0, chorale: 0, divisions: 0, full: 0 };
  for (let v = 0; v < count; v++) {
    const energy = count === 1 ? 0.5 : arc(v / (count - 1));
    const level = Math.min(4, Math.floor(energy * 5));
    let kind: Kind = v === 0 && count > 1 ? 'harp' : 'song';
    if (v > 0) {
      let options = BY_ENERGY[level].filter((k) => NEEDS[k] <= voices && k !== last);
      if (!options.length) options = (['song', 'harp'] as Kind[]).filter((k) => k !== last);
      // The texture heard least so far, so a long piece keeps changing colour.
      const fewest = Math.min(...options.map((k) => used[k]));
      kind = rng.pick(options.filter((k) => used[k] === fewest));
    }
    used[kind]++;
    out.push({ kind, major: v >= m0 && v < m1, energy, contour: rng.int(4) });
    last = kind;
  }
  return out;
}

/* ------------------------------------------------------------------ bars */

interface Bar {
  t: number;
  /** Bar of the ground, 0..7. */
  b: number;
  chord: Chord;
  next: Chord;
  major: boolean;
  tonic: number;
  energy: number;
  rng: Rng;
  /** 0..1: how busy the slice is. */
  busy: number;
  /** The slice is one byte repeated. */
  plain: boolean;
  /** Violin targets on this bar's downbeat and the next one's. */
  from: number;
  to: number;
  emit(part: Part, time: number, dur: number, pitch: number, vel: number): void;
}

/** Rhythm cells for one bar of 3/4, in eighths. */
const CALM = [[6], [4, 2], [3, 1, 2], [2, 4]];
const MOVING = [[2, 2, 2], [3, 1, 2], [2, 1, 1, 2], [4, 1, 1], [2, 2, 1, 1]];
const BUSY = [[1, 1, 1, 1, 2], [2, 1, 1, 1, 1], [1, 1, 2, 1, 1], [1, 1, 1, 1, 1, 1], [3, 1, 1, 1]];

function cellFor(bar: Bar, calmer = 0): number[] {
  const level = bar.plain ? 0 : bar.busy - calmer;
  const set = level < 0.3 ? CALM : level < 0.7 ? MOVING : BUSY;
  return set[bar.rng.int(set.length)];
}

/** A line from one target to the next, through the bar's own rhythm and turns. */
function line(bar: Bar, part: Part, from: number, to: number, cell: readonly number[], vel: number, cadence: boolean): void {
  const scale = scaleOver(bar.chord, bar.major);
  const a = toStep(from, scale, bar.tonic);
  const z = toStep(to, scale, bar.tonic);
  const n = cadence ? 1 : cell.length;
  const steps: number[] = [a];
  // Each bar's line bows up or down on its way, the more so when it has little distance to go.
  const bow = (bar.rng.chance(0.5) ? 1 : -1) * (Math.abs(z - a) <= 1 ? 2 + bar.rng.int(2) : bar.rng.int(2));
  for (let i = 1; i < n; i++) {
    let k = Math.round(a + ((z - a) * i) / n + (bow * 4 * i * (n - i)) / (n * n));
    if (bar.rng.chance(0.38)) k += bar.rng.chance(0.5) ? 1 : -1;
    // A note never simply repeats: it turns to a neighbour instead.
    if (k === steps[i - 1]) k += z >= a ? 1 : -1;
    steps.push(k);
  }
  // Approach the next target by a step rather than landing on it early.
  if (n > 1 && steps[n - 1] === z) steps[n - 1] = z + (bar.rng.chance(0.5) ? 1 : -1);
  let at = 0;
  const lengths = cadence ? [6] : cell;
  steps.forEach((k, i) => {
    const pitch = fromStep(k, scale, bar.tonic);
    const len = lengths[i] / 2;
    const accent = i === 0 ? 0.08 : 0;
    bar.emit(part, bar.t + at, len * 0.96, pitch, vel + accent + (bar.rng.float() - 0.5) * 0.06);
    // A grace from above now and then, where the slice is lively.
    if (!bar.plain && i > 0 && len >= 1 && bar.rng.chance(0.12 + 0.25 * bar.busy)) {
      bar.emit(part, bar.t + at - 0.12, 0.12, fromStep(k + 1, scale, bar.tonic), vel * 0.8);
    }
    at += len;
  });
}

function ground(bar: Bar, kind: Kind | 'intro' | 'coda', vel: number): void {
  const p = bar.tonic + bar.chord.bass;
  if (kind === 'divisions' || kind === 'full') {
    // Half and quarter, the quarter passing toward the next bass note.
    const q = bar.tonic + bar.next.bass;
    const pass = q === p ? p + 12 : q > p ? q - 1 : q + 1;
    bar.emit('cello', bar.t, 1.95, p, vel);
    bar.emit('cello', bar.t + 2, 0.95, Math.abs(pass - p) > 7 ? p + 7 : pass, vel * 0.85);
  } else {
    bar.emit('cello', bar.t, 2.95, p, vel);
  }
}

/** Chord tones from `lo` upward over `span` semitones. */
function spread(bar: Bar, lo: number, span: number): number[] {
  const pcs = bar.chord.tones.map(pcOf);
  const out: number[] = [];
  for (let p = lo; p < lo + span; p++) if (pcs.includes(pcOf(p - bar.tonic))) out.push(p);
  return out;
}

function arpeggio(bar: Bar, vel: number, lo: number): void {
  const sub = bar.plain ? 6 : bar.busy < 0.35 ? 6 : bar.busy < 0.75 ? 9 : 12;
  const tones = spread(bar, lo, sub === 6 ? 20 : 26);
  const shape = bar.rng.int(4);
  const len = tones.length;
  for (let i = 0; i < sub; i++) {
    let k: number;
    if (shape === 0) k = i % len;
    else if (shape === 1) k = len - 1 - (i % len);
    else if (shape === 2) {
      const span = 2 * (len - 1);
      const m = i % span;
      k = m < len ? m : span - m;
    } else k = [0, 2, 1, 3, 2, 4, 3, 5][i % 8] % len;
    const at = (3 * i) / sub;
    bar.emit('harp', bar.t + at, 1.4, tones[k], vel * (i === 0 ? 1 : 0.82) + (bar.rng.float() - 0.5) * 0.05);
  }
}

/** Sustained chord tones, voiced near one register so the chords move smoothly. */
function chorale(bar: Bar, vel: number): void {
  const pcs = bar.chord.tones.map(pcOf);
  const voices = [nearest(pcs, bar.tonic, 67), nearest(pcs, bar.tonic, 62), nearest(pcs, bar.tonic, 57)];
  const used = new Set<number>();
  for (const p of voices) {
    if (used.has(p)) continue;
    used.add(p);
    bar.emit('strings', bar.t, 2.98, p, vel);
  }
}

function glass(bar: Bar, vel: number, count: number): void {
  const tones = spread(bar, bar.tonic + 36, 18);
  const slots = [0, 1, 2, 3, 4, 5];
  bar.rng.shuffle(slots);
  for (let i = 0; i < count; i++) {
    bar.emit('celesta', bar.t + slots[i] / 2, 1.5, tones[bar.rng.int(tones.length)], vel * (0.8 + 0.2 * bar.rng.float()));
  }
}

/** Running notes on the scale: one turn of divisions for the viola. */
function divisions(bar: Bar, vel: number): void {
  const scale = scaleOver(bar.chord, bar.major);
  const sub = bar.plain || bar.busy < 0.4 ? 6 : 12;
  let k = toStep(nearest(bar.chord.tones.map(pcOf), bar.tonic, bar.tonic + 19), scale, bar.tonic);
  let dir = bar.rng.chance(0.5) ? 1 : -1;
  const lo = toStep(bar.tonic + 10, scale, bar.tonic);
  const hi = toStep(bar.tonic + 29, scale, bar.tonic);
  for (let i = 0; i < sub; i++) {
    bar.emit('viola', bar.t + (3 * i) / sub, (3 / sub) * 0.92, fromStep(k, scale, bar.tonic), vel * (i % (sub / 3) === 0 ? 1 : 0.8));
    if (bar.rng.chance(0.18) || k + dir < lo || k + dir > hi) dir = -dir;
    k += bar.rng.chance(0.2) ? 2 * dir : dir;
  }
}

/** Long notes under the melody, moving to the nearest tone of each chord. */
function counter(bar: Bar, part: Part, around: number, vel: number): void {
  const p = nearest(bar.chord.tones.map(pcOf), bar.tonic, around);
  const cell = bar.plain || bar.rng.chance(0.5) ? [6] : [4, 2];
  if (cell.length === 1) bar.emit(part, bar.t, 2.95, p, vel);
  else {
    bar.emit(part, bar.t, 1.95, p, vel);
    const q = nearest(bar.next.tones.map(pcOf), bar.tonic, around);
    bar.emit(part, bar.t + 2, 0.95, q === p ? p + (bar.rng.chance(0.5) ? 2 : -1) : q, vel * 0.9);
  }
}

function variationBar(bar: Bar, kind: Kind, voices: number): void {
  const e = bar.energy;
  const v = 0.42 + 0.34 * e;
  const cadence = bar.b === 7;
  ground(bar, kind, v + 0.05);
  switch (kind) {
    case 'harp':
      arpeggio(bar, v, bar.tonic + 12);
      if (voices >= 4 && bar.b % 4 === 3) glass(bar, v * 0.7, 1);
      break;
    case 'song':
      arpeggio(bar, v * 0.8, bar.tonic + 12);
      line(bar, 'violin', bar.from, bar.to, cellFor(bar), v, cadence);
      break;
    case 'glass':
      arpeggio(bar, v * 0.7, bar.tonic + 19);
      glass(bar, v, bar.plain ? 2 : 2 + Math.floor(bar.busy * 4));
      break;
    case 'chorale':
      chorale(bar, v * 0.9);
      line(bar, 'viola', bar.from - 12, bar.to - 12, cellFor(bar, 0.35), v * 0.95, cadence);
      if (voices >= 6) counter(bar, 'flute', bar.tonic + 31, v * 0.75);
      break;
    case 'divisions':
      divisions(bar, v * 0.85);
      line(bar, 'flute', bar.from + 5, bar.to + 5, cellFor(bar, 0.5), v * 0.95, cadence);
      if (voices >= 6) chorale(bar, v * 0.6);
      break;
    case 'full':
      arpeggio(bar, v * 0.85, bar.tonic + 12);
      line(bar, 'violin', bar.from, bar.to, cellFor(bar), v, cadence);
      counter(bar, 'viola', bar.tonic + 19, v * 0.8);
      chorale(bar, v * 0.7);
      if (voices >= 7) glass(bar, v * 0.8, 1 + bar.rng.int(2));
      break;
  }
}

/** The violin's outline for one variation: a target on each downbeat, on a tone of that bar's chord. */
function outline(chords: readonly Chord[], nextFirst: Chord, tonic: number, contour: number): number[] {
  const centre = tonic + 26;
  const shapes = [
    [0, 2, 4, 6, 7, 5, 3, 1, 0],
    [7, 6, 5, 4, 3, 2, 2, 1, 0],
    [0, 3, 1, 4, 2, 6, 4, 2, 0],
    [3, 5, 7, 4, 6, 3, 2, 1, 0],
  ][contour];
  return shapes.map((s, b) => {
    const chord = b < 8 ? chords[b] : nextFirst;
    return nearest(chord.tones.map(pcOf), tonic, centre - 7 + Math.round(s * 2.4));
  });
}

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export function compose(bytes: Uint8Array): Score {
  const size = bytes.length;
  const head = new Uint8Array(32);
  head.set(bytes.subarray(0, 32));
  const seed = mix(size, hashRange(head, 0, 32));
  const rng = new Rng(seed);
  const g = GROUNDS[rng.int(GROUNDS.length)];
  const pc = [2, 4, 5, 7, 9, 0, 10, 11][rng.int(8)];
  // Put the ground's lowest note at or above the cello's C.
  const low = Math.min(...g.minor.map((c) => c.bass), ...g.major.map((c) => c.bass));
  let tonic = 36 + pc;
  while (tonic + low < 36) tonic += 12;
  const bpm = 58 + rng.int(9);
  const voices = budget(size);

  const barSeconds = (3 * 60) / bpm;
  const count = size === 0 ? 0 : Math.max(1, Math.round((targetSeconds(size) - 13 * barSeconds) / (8 * barSeconds)));
  const plan = planVariations(count, voices, rng.fork(1));
  const parts = slices(size, count * 8);

  const notes: Record<Part, Score['tracks'][number]['notes']> = { cello: [], harp: [], violin: [], viola: [], flute: [], celesta: [], strings: [] };
  const emit = (part: Part, time: number, dur: number, pitch: number, vel: number) => {
    notes[part].push({ time: Math.max(0, time), dur: Math.max(0.05, dur), pitch: Math.round(clamp(pitch, 24, 108)), vel: clamp(vel, 0.05, 1) });
  };
  const labels: Score['parts'] = [];
  const blank = new Rng(0);
  const bar = (t: number, b: number, chords: readonly Chord[], major: boolean, energy: number, nextChord: Chord): Bar => ({
    t, b, chord: chords[b], next: nextChord, major, tonic, energy, rng: blank, busy: 0, plain: true, from: 0, to: 0, emit,
  });

  // The ground alone.
  let t = 0;
  labels.push({ beat: 0, label: L('主题', 'Ground') });
  for (let b = 0; b < 8; b++) {
    const x = bar(t, b, g.minor, false, 0.3, g.minor[(b + 1) % 8]);
    ground(x, 'intro', 0.58 + (b === 0 ? 0.06 : 0));
    t += 3;
  }
  const bodyStart = t;

  plan.forEach((vari, v) => {
    const chords = vari.major ? g.major : g.minor;
    const after = plan[v + 1];
    const nextChords = after ? (after.major ? g.major : g.minor) : g.minor;
    const targets = outline(chords, nextChords[0], tonic, vari.contour);
    const label = `${v + 1}`;
    labels.push({ beat: t, label: vari.major ? L(`变奏 ${label}（大调）`, `Variation ${label} (major)`) : L(`变奏 ${label}`, `Variation ${label}`) });
    for (let b = 0; b < 8; b++) {
      const [start, end] = parts[v * 8 + b];
      const r = region(bytes, start, end);
      // A slice of one repeated byte reads the same at any length, so uniform stretches repeat.
      const key = r.odd ? r.hash : mix(r.mode, size, 0x0dd);
      const x = bar(t, b, chords, vari.major, vari.energy, b < 7 ? chords[b + 1] : nextChords[0]);
      x.rng = new Rng(mix(key, b, 0xba5));
      x.busy = r.density;
      x.plain = r.odd === 0;
      x.from = targets[b];
      x.to = targets[b + 1];
      variationBar(x, vari.kind, voices);
      t += 3;
    }
  });
  const bodyEnd = t;

  // Coda: the second half of the ground under a chorale, then the major chord.
  labels.push({ beat: t, label: L('尾声', 'Coda') });
  for (let b = 4; b < 8; b++) {
    const x = bar(t, b, g.minor, false, 0.4, g.minor[(b + 1) % 8]);
    ground(x, 'coda', 0.55);
    if (voices >= 5) chorale(x, 0.4);
    if (voices >= 4) counter(x, 'viola', tonic + 19, 0.4);
    t += 3;
  }
  const final: Chord = ch(0, 0, 4, 7);
  emit('cello', t, 6, tonic, 0.55);
  emit('cello', t, 6, tonic - 12 >= 36 ? tonic - 12 : tonic + 7, 0.4);
  const rolled = [12, 19, 24, 28, 31, 36].map((d) => tonic + d);
  rolled.forEach((p, i) => emit('harp', t + i * 0.12, 5.5 - i * 0.12, p, 0.5 - i * 0.03));
  if (voices >= 5) for (const p of [tonic + 16, tonic + 19, tonic + 24]) emit('strings', t, 6, p, 0.42);
  if (voices >= 3) emit('violin', t, 6, nearest(final.tones, tonic, tonic + 28), 0.4);
  if (voices >= 4) emit('celesta', t + 1.5, 3, tonic + 48, 0.35);
  ritardando(notes, t - 6, 12);
  const beats = ORDER.reduce((m, p) => notes[p].reduce((mm, n) => Math.max(mm, n.time + n.dur), m), t);

  const tracks: Track[] = ORDER.filter((p) => notes[p].length).map((p) => ({
    ...VOICES[p],
    notes: notes[p].sort((a, b) => a.time - b.time || a.pitch - b.pitch),
  }));
  return {
    bpm,
    beats,
    tracks,
    key: L(`${NAMES[pc]} 小调`, `${NAMES[pc]} minor`),
    meter: [3, 4],
    reverb: { size: 0.82, damp: 0.42 },
    echo: { beats: 1.5, feedback: 0.28 },
    master: {},
    map: [[0, 0], [bodyStart, 0], [bodyEnd, size], [beats, size]],
    parts: labels,
  };
}

/** Slow the last bars: time after `from` stretches until it runs a third slower. */
function ritardando(notes: Record<Part, Score['tracks'][number]['notes']>, from: number, span: number): void {
  const warp = (x: number) => {
    if (x <= from) return x;
    const u = (x - from) / span;
    return from + span * (u + 0.33 * u * u);
  };
  for (const list of Object.values(notes)) {
    for (const n of list) {
      const end = warp(n.time + n.dur);
      n.time = warp(n.time);
      n.dur = end - n.time;
    }
  }
}

export const music: Reader<Score> = {
  styles: [{ id: 'passacaglia', name: L('Claude Opus 5.5', 'Claude Opus 5.5') }],
  read({ bytes, style }) {
    if (style !== 'passacaglia') throw new Error(`Unknown music style: ${style}`);
    return compose(bytes);
  },
};
