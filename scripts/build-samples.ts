/**
 * Build FileArt's recorded instruments, public/samples/<instrument>.bin, from free sample
 * libraries (credits in public/samples/CREDITS.md).
 *
 *   node scripts/build-samples.ts --fetch        download the sources into .scratch/samples-src
 *   node scripts/build-samples.ts [names...]     convert them (all instruments by default)
 *
 * Fetching needs `tar` with xz support (the piano) and `7z` (the guitar). Converting needs only
 * Node: WAV decoding, resampling, pitch detection, looping and encoding are all done here.
 * Each sample is mixed to mono, trimmed, tuned by measuring its pitch, resampled to 24 to 32 kHz,
 * looped (sustained sounds) or cut where it falls silent (struck and plucked sounds), levelled,
 * and stored in FileArt's 4.5-bit ADPCM (src/render/audio/codec.ts).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import type { Instrument } from '../src/core/types.ts';
import { BANK_MAGIC, HEADER_BYTES, ZONE_BYTES } from '../src/render/audio/bank.ts';
import { type Bits, decode, encode, fitPredictors } from '../src/render/audio/codec.ts';

const SRC = '.scratch/samples-src';
/** Zones that keep at least this signal-to-noise ratio with 3-bit frames use them. */
const MIN_SNR_3BIT = 38;
const OUT = 'public/samples';

/* ---------------------------------------------------------------- sources */

interface Source {
  dir: string;
  /** A GitHub repository fetched file by file, or an archive. */
  repo?: string;
  archive?: { url: string; file: string; unpack: (file: string, into: string) => void };
}

const SOURCES = {
  vsco: { dir: 'vsco', repo: 'sgossner/VSCO-2-CE' },
  vcsl: { dir: 'vcsl', repo: 'sgossner/VCSL' },
  salamander: {
    dir: 'salamander',
    archive: {
      url: 'https://freepats.zenvoid.org/Piano/SalamanderGrandPiano/SalamanderGrandPianoV3+20161209_44khz16bit.tar.xz',
      file: 'salamander44.tar.xz',
      unpack: (file, into) => execFileSync('tar', ['-xJf', file, '-C', into, '--wildcards', '*.wav', '*.sfz'], { stdio: 'inherit' }),
    },
  },
  guitar: {
    dir: 'guitar',
    archive: {
      url: 'https://freepats.zenvoid.org/Guitar/SpanishClassicalGuitar/SpanishClassicalGuitar-SFZ-20190618.7z',
      file: 'SpanishClassicalGuitar-SFZ-20190618.7z',
      unpack: (file, into) => execFileSync('7z', ['x', '-y', `-o${into}`, file], { stdio: 'inherit' }),
    },
  },
} satisfies Record<string, Source>;

type SourceId = keyof typeof SOURCES;

/* ------------------------------------------------------------ instruments */

interface Take {
  path: string;
  /** Note name from the file name, e.g. "F#3"; libraries disagree on octave numbers. */
  note: string;
  layer: number;
  /** Lower tiers fill in only below the range of higher ones (an ensemble built of sections). */
  tier?: number;
}

interface Spec {
  name: Instrument;
  source: SourceId;
  /** The takes among the source's files. */
  pick(path: string): Omit<Take, 'path'> | null;
  /** Top velocity (0..1) of each layer, softest first. */
  layers: number[];
  /** Output sample rate for a pitch. */
  rate(midi: number): number;
  /** Sustained sounds loop; the others ring down and are cut when quiet or at `seconds`. */
  sustain: boolean;
  /** Longest stored ring for struck and plucked sounds. */
  seconds?(midi: number): number;
  /** Loop the last stretch of a ringing sound, so long notes keep decaying past the recording. */
  tailLoop?: boolean;
  /** Length of a sustain loop in seconds. */
  loop?: number;
  /** Seconds after the onset before a loop may start. */
  settle?: number;
  /** Keep only takes at least this many semitones apart (for chromatically sampled sources). */
  spacing?: number;
  /**
   * How far to even out loudness between the notes of a layer: 1 levels every note, 0.5 keeps
   * half of each note's difference (a consistent library's natural balance across the range).
   */
  evenness?: number;
}

const name = (re: RegExp, layer: (m: RegExpMatchArray) => number | null, tier?: number) => (path: string) => {
  const m = path.match(re);
  if (!m) return null;
  const l = layer(m);
  return l === null ? null : { note: m[1], layer: l, ...(tier !== undefined && { tier }) };
};

const SALAMANDER_LAYERS = [4, 8, 11, 14];

const SPECS: Spec[] = [
  {
    name: 'piano',
    source: 'salamander',
    pick: name(/\/([A-G]#?\d)v(\d+)\.wav$/, (m) => {
      const i = SALAMANDER_LAYERS.indexOf(Number(m[2]));
      return i < 0 ? null : i;
    }),
    layers: [0.4, 0.57, 0.77, 1],
    rate: (m) => (m < 57 ? 24000 : 28000),
    sustain: false,
    seconds: (m) => Math.max(1.2, Math.min(3.2, 3.2 - (m - 40) * 0.04)),
    tailLoop: true,
    evenness: 0.5,
  },
  {
    name: 'violin',
    source: 'vsco',
    pick: name(/Strings\/Solo Violin\/Arco Vib\/LLVln_ArcoVib_([A-G]#?\d)_(p|f)\.wav$/, (m) => (m[2] === 'p' ? 0 : 1)),
    layers: [0.6, 1],
    rate: () => 28000,
    sustain: true,
    loop: 0.8,
  },
  {
    name: 'viola',
    source: 'vsco',
    pick: name(/Strings\/Viola Section\/susvib\/ViolaEns_susvib_([A-G]#?\d)_v([12])_1\.wav$/, (m) => Number(m[2]) - 1),
    layers: [0.6, 1],
    rate: () => 28000,
    sustain: true,
    loop: 0.8,
  },
  {
    name: 'cello',
    source: 'vsco',
    pick: name(/Strings\/Cello Section\/susvib\/susvib_([A-G]#?\d)_v([13])_1\.wav$/, (m) => (m[2] === '1' ? 0 : 1)),
    layers: [0.6, 1],
    rate: () => 28000,
    sustain: true,
    loop: 0.8,
  },
  {
    name: 'contrabass',
    source: 'vsco',
    pick: name(/Strings\/Solo Contrabass\/SusVib\/BKCtbss_SusVib_([A-G]#?\d)_v([13])_rr1\.wav$/, (m) => (m[2] === '1' ? 0 : 1)),
    layers: [0.6, 1],
    rate: () => 24000,
    sustain: true,
    loop: 0.8,
  },
  {
    name: 'strings',
    source: 'vsco',
    pick: (path) =>
      name(/Strings\/Violin Section\/susVib\/VlnEns_susVib_([A-G]#?\d)_v([12])\.wav$/, (m) => Number(m[2]) - 1, 0)(path) ??
      name(/Strings\/Viola Section\/susvib\/ViolaEns_susvib_([A-G]#?\d)_v([12])_1\.wav$/, (m) => Number(m[2]) - 1, 1)(path) ??
      name(/Strings\/Cello Section\/susvib\/susvib_([A-G]#?\d)_v([13])_1\.wav$/, (m) => (m[2] === '1' ? 0 : 1), 2)(path),
    layers: [0.6, 1],
    rate: () => 28000,
    sustain: true,
    loop: 0.8,
  },
  {
    name: 'harpsichord',
    source: 'vcsl',
    pick: name(/Harpsichord, French\/Sustains\/Harpsi2_Normal_([A-G]#?\d)_rr1_Main\.wav$/, () => 0),
    layers: [1],
    spacing: 3,
    rate: () => 28000,
    sustain: false,
    seconds: (m) => Math.max(1.4, Math.min(3, 3 - (m - 40) * 0.05)),
  },
  {
    name: 'harp',
    source: 'vcsl',
    // One layer: mezzo-forte, with the forte take only for the lowest string, which has no other.
    pick: name(/Concert Harp\/KSHarp_([A-G]#?\d)_(p|mp|mf|f)\d\.wav$/, (m) => (m[2] !== 'f' || m[1] === 'E1' ? 0 : null)),
    layers: [1],
    rate: () => 24000,
    sustain: false,
    seconds: (m) => Math.max(1.2, Math.min(3, 3 - (m - 40) * 0.05)),
  },
  {
    name: 'guitar',
    source: 'guitar',
    pick: name(/samples\/([A-G]#?\d)\.wav$/, () => 0),
    layers: [1],
    spacing: 3,
    rate: () => 28000,
    sustain: false,
    seconds: (m) => Math.max(1.2, Math.min(2.8, 2.8 - (m - 40) * 0.04)),
  },
  {
    name: 'flute',
    source: 'vsco',
    pick: name(/Woodwinds\/Flute\/susvib\/LDFlute_susvib_([A-G]#?\d)_v1_1\.wav$/, () => 0),
    layers: [1],
    rate: () => 28000,
    sustain: true,
    loop: 0.8,
  },
  {
    name: 'clarinet',
    source: 'vsco',
    pick: name(/Woodwinds\/Clarinet\/susLong\/DCClar_susLong_([A-G]#?\d)_v([13])_rr1_sum\.wav$/, (m) => (m[2] === '1' ? 0 : 1)),
    layers: [0.6, 1],
    rate: () => 28000,
    sustain: true,
    loop: 0.6,
  },
  {
    name: 'oboe',
    source: 'vsco',
    pick: name(/Woodwinds\/Oboe\/Vib\/Oboe_Vib_([A-G]#?\d)_v([13])_Main\.wav$/, (m) => (m[2] === '1' ? 0 : 1)),
    layers: [0.6, 1],
    rate: () => 28000,
    sustain: true,
    loop: 0.6,
  },
  {
    name: 'marimba',
    source: 'vcsl',
    pick: name(/Marimba\/Marimba_hit_Outrigger_([A-G]#?\d)_(soft|med|loud)_01\.wav$/, (m) => (m[2] === 'med' ? null : m[2] === 'soft' ? 0 : 1)),
    layers: [0.55, 1],
    rate: () => 24000,
    sustain: false,
    seconds: () => 1.6,
  },
];

/* ------------------------------------------------------------------ fetch */

async function download(url: string, to: string): Promise<void> {
  if (existsSync(to)) return;
  mkdirSync(dirname(to), { recursive: true });
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      writeFileSync(to, new Uint8Array(await res.arrayBuffer()));
      return;
    } catch (err) {
      if (attempt >= 4) throw err;
    }
  }
}

async function repoFiles(source: Source): Promise<string[]> {
  const cache = join(SRC, source.dir, 'tree.json');
  if (!existsSync(cache)) await download(`https://api.github.com/repos/${source.repo}/git/trees/master?recursive=1`, cache);
  const tree = JSON.parse(readFileSync(cache, 'utf8')) as { tree: Array<{ path: string; type: string }> };
  return tree.tree.filter((e) => e.type === 'blob').map((e) => e.path);
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

async function fetchSources(specs: Spec[]): Promise<void> {
  for (const id of new Set(specs.map((s) => s.source))) {
    const source: Source = SOURCES[id];
    const root = join(SRC, source.dir);
    mkdirSync(root, { recursive: true });
    if (source.archive) {
      const file = join(root, source.archive.file);
      console.log(`${id}: ${source.archive.url}`);
      await download(source.archive.url, file);
      if (!walk(root).some((p) => p.endsWith('.wav'))) source.archive.unpack(file, root);
      continue;
    }
    const files = (await repoFiles(source)).filter((p) => specs.some((s) => s.source === id && s.pick(p)));
    console.log(`${id}: ${files.length} files from ${source.repo}`);
    const queue = files.slice();
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        const url = `https://raw.githubusercontent.com/${source.repo}/master/${p.split('/').map(encodeURIComponent).join('/')}`;
        await download(url, join(root, p));
      }
    }));
  }
}

function takes(spec: Spec): Take[] {
  const root = join(SRC, SOURCES[spec.source].dir);
  return walk(root)
    .map((p) => relative(root, p).replaceAll('\\', '/'))
    .flatMap((p) => {
      const t = spec.pick(p);
      return t ? [{ path: join(root, p), ...t }] : [];
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

/* -------------------------------------------------------------------- WAV */

function readWav(path: string): { rate: number; mono: Float64Array } {
  const buf = readFileSync(path);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const tag = (o: number) => buf.toString('latin1', o, o + 4);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error(`${path}: not a WAV file`);
  let fmt = 0, channels = 0, rate = 0, bits = 0, data = -1, size = 0;
  for (let o = 12; o + 8 <= buf.length; ) {
    const id = tag(o);
    const len = view.getUint32(o + 4, true);
    if (id === 'fmt ') {
      fmt = view.getUint16(o + 8, true);
      channels = view.getUint16(o + 10, true);
      rate = view.getUint32(o + 12, true);
      bits = view.getUint16(o + 22, true);
      if (fmt === 0xfffe) fmt = view.getUint16(o + 32, true);
    } else if (id === 'data') {
      data = o + 8;
      size = Math.min(len, buf.length - data);
    }
    o += 8 + len + (len & 1);
  }
  if (data < 0) throw new Error(`${path}: no data chunk`);
  const width = bits / 8;
  const frames = Math.floor(size / (width * channels));
  const mono = new Float64Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const o = data + (i * channels + c) * width;
      let v: number;
      if (fmt === 3) v = bits === 64 ? view.getFloat64(o, true) : view.getFloat32(o, true);
      else if (bits === 16) v = view.getInt16(o, true) / 32768;
      else if (bits === 24) v = ((view.getUint8(o) | (view.getUint8(o + 1) << 8) | (view.getInt8(o + 2) << 16)) / 8388608);
      else if (bits === 32) v = view.getInt32(o, true) / 2147483648;
      else if (bits === 8) v = (view.getUint8(o) - 128) / 128;
      else throw new Error(`${path}: ${bits}-bit samples`);
      sum += v;
    }
    mono[i] = sum / channels;
  }
  return { rate, mono };
}

/* -------------------------------------------------------------- analysis */

const NOTES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** MIDI number of a note name in scientific pitch notation (C4 = 60). */
function midiOf(note: string): number {
  const m = note.match(/^([A-G])(#?)(-?\d)$/)!;
  return NOTES[m[1]] + (m[2] ? 1 : 0) + 12 * (Number(m[3]) + 1);
}

/** YIN's cumulative mean normalized difference over lags [1, maxLag]. */
function cmnd(x: Float64Array, start: number, win: number, maxLag: number): Float64Array {
  const d = new Float64Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let s = 0;
    for (let i = start; i < start + win; i++) {
      const v = x[i] - x[i + tau];
      s += v * v;
    }
    d[tau] = s;
  }
  d[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    run += d[tau];
    d[tau] = run > 0 ? (d[tau] * tau) / run : 1;
  }
  return d;
}

/**
 * The sounding pitch, as a fractional MIDI number, near the file's note name. Tries the name an
 * octave either side as well, since libraries number octaves differently.
 */
function measurePitch(x: Float64Array, rate: number, onset: number, nominal: number, settle: number): { midi: number; base: number } | null {
  const candidates = [nominal - 12, nominal, nominal + 12];
  const longest = rate / (440 * 2 ** ((candidates[0] - 69 - 1.5) / 12));
  const win = Math.max(2048, Math.ceil(longest * 3));
  const maxLag = Math.ceil(longest);
  const hop = Math.round(0.08 * rate);
  const results: number[] = [];
  let votes = [0, 0, 0];
  for (let w = 0; w < 9; w++) {
    const start = onset + Math.round(settle * rate) + w * hop;
    if (start + win + maxLag >= x.length) break;
    const d = cmnd(x, start, win, maxLag);
    // The shortest candidate period with a clear dip wins, as in YIN.
    let chosen = -1;
    let lag = 0;
    for (let c = 2; c >= 0; c--) {
      const period = rate / (440 * 2 ** ((candidates[c] - 69) / 12));
      const lo = Math.max(2, Math.floor(period * 2 ** (-1.2 / 12)));
      const hi = Math.min(maxLag - 1, Math.ceil(period * 2 ** (1.2 / 12)));
      let best = lo;
      for (let t = lo; t <= hi; t++) if (d[t] < d[best]) best = t;
      if (d[best] < 0.3) {
        chosen = c;
        lag = best;
        break;
      }
    }
    if (chosen < 0) continue;
    const a = d[lag - 1], b = d[lag], c2 = d[lag + 1];
    const den = a - 2 * b + c2;
    const frac = den > 0 ? (0.5 * (a - c2)) / den : 0;
    const f0 = rate / (lag + frac);
    results.push(69 + 12 * Math.log2(f0 / 440));
    votes[chosen]++;
  }
  if (results.length < 3) return null;
  const c = votes.indexOf(Math.max(...votes));
  const base = candidates[c];
  const near = results.filter((r) => Math.abs(r - base) < 0.8).sort((p, q) => p - q);
  if (near.length < 3) return null;
  return { midi: near[Math.floor(near.length / 2)], base };
}

/** RMS in blocks of `block` samples. */
function envelope(x: Float64Array, block: number): Float64Array {
  const n = Math.floor(x.length / block);
  const out = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    let s = 0;
    for (let i = b * block; i < (b + 1) * block; i++) s += x[i] * x[i];
    out[b] = Math.sqrt(s / block);
  }
  return out;
}

function onsetOf(x: Float64Array, rate: number): number {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const thresh = peak * 0.01;
  let i = 0;
  while (i < x.length && Math.abs(x[i]) < thresh) i++;
  return Math.max(0, i - Math.round(0.002 * rate));
}

/** Windowed-sinc resampler (Blackman window, 24 zero crossings a side), from a kernel table. */
function resample(x: Float64Array, from: number, to: number): Float64Array {
  if (from === to) return x.slice();
  const ratio = to / from;
  const fc = 0.94 * Math.min(1, ratio);
  const half = 24 / fc;
  const OVER = 512;
  const size = Math.ceil(half * OVER) + 2;
  const kernel = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const u = Math.min(half, i / OVER);
    const z = fc * u;
    const sinc = z === 0 ? 1 : Math.sin(Math.PI * z) / (Math.PI * z);
    const w = 0.42 + 0.5 * Math.cos((Math.PI * u) / half) + 0.08 * Math.cos((2 * Math.PI * u) / half);
    kernel[i] = fc * sinc * w;
  }
  const n = Math.floor(x.length * ratio);
  const out = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const t = j / ratio;
    const k0 = Math.max(0, Math.ceil(t - half));
    const k1 = Math.min(x.length - 1, Math.floor(t + half));
    let s = 0;
    for (let k = k0; k <= k1; k++) {
      const a = Math.abs(t - k) * OVER;
      const i = a | 0;
      s += x[k] * (kernel[i] + (kernel[i + 1] - kernel[i]) * (a - i));
    }
    out[j] = s;
  }
  return out;
}

/**
 * Refine a pitch estimate to the frequency of the fundamental partial: the peak of a
 * Hann-windowed spectrum scanned within 40 cents of the estimate, averaged over the window.
 */
function refinePitch(x: Float64Array, rate: number, start: number, midi: number): number {
  const f0 = 440 * 2 ** ((midi - 69) / 12);
  const len = Math.min(x.length - start, Math.round(rate * 0.8));
  if (len < rate * 0.25) return midi;
  const power = (cents: number) => {
    const w = (2 * Math.PI * f0 * 2 ** (cents / 1200)) / rate;
    let re = 0;
    let im = 0;
    for (let i = 0; i < len; i++) {
      const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / len);
      re += x[start + i] * h * Math.cos(w * i);
      im -= x[start + i] * h * Math.sin(w * i);
    }
    return re * re + im * im;
  };
  let best = 0;
  let bestP = -1;
  const scan = new Map<number, number>();
  for (let c = -40; c <= 40; c += 2) {
    const p = power(c);
    scan.set(c, p);
    if (p > bestP) { bestP = p; best = c; }
  }
  if (best === -40 || best === 40) return midi;
  const a = Math.log(scan.get(best - 2)! + 1e-30), b = Math.log(bestP + 1e-30), c = Math.log(scan.get(best + 2)! + 1e-30);
  const den = a - 2 * b + c;
  const off = den < 0 ? (0.5 * (a - c)) / den : 0;
  return midi + (best + 2 * off) / 100;
}

let tunes: Map<string, number> | null = null;
const salamanderTunes = () => (tunes ??= salamanderTuning(join(SRC, SOURCES.salamander.dir)));

/** Tuning offsets in Salamander's own retuned SFZ, in semitones by sample file name. */
function salamanderTuning(root: string): Map<string, number> {
  const tune = new Map<string, number>();
  const sfz = walk(root).find((p) => p.endsWith('Retuned.sfz'));
  if (!sfz) return tune;
  for (const line of readFileSync(sfz, 'latin1').split('\n')) {
    const m = line.match(/sample=\S*?([A-G]#?\d+v\d+\.wav).*pitch_keycenter=(\d+)/);
    if (!m) continue;
    const t = line.match(/tune=(-?\d+)/);
    tune.set(m[1], Number(m[2]) - (t ? Number(t[1]) : 0) / 100);
  }
  return tune;
}

/** Normalized correlation of x[a - w, a) and x[b - w, b). */
function corr(x: Float64Array, a: number, b: number, w: number): number {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < w; i++) {
    const p = x[a - w + i];
    const q = x[b - w + i];
    ab += p * q; aa += p * p; bb += q * q;
  }
  return ab / Math.sqrt(aa * bb + 1e-20);
}

interface Zone {
  take: Take;
  root: number;
  rate: number;
  pcm: Float64Array;
  loopStart: number;
  loopEnd: number;
  /** Decay of a looped ring in nepers per second of the recording; 0 for a steady loop. */
  decay: number;
  /** Loudness used to level the layers. */
  loudness: number;
  /** How well a sustain loop's seam matches, as a correlation. */
  match?: number;
  lo: number;
  hi: number;
  velHi: number;
}

function prepare(spec: Spec, take: Take): Zone | null {
  const { rate: srcRate, mono } = readWav(take.path);
  // Remove DC.
  let mean = 0;
  for (const v of mono) mean += v;
  mean /= mono.length;
  for (let i = 0; i < mono.length; i++) mono[i] -= mean;
  const onset = onsetOf(mono, srcRate);
  const settle = spec.sustain ? 0.35 : 0.12;
  let pitch: { midi: number; base: number } | null;
  const listed = spec.source === 'salamander' ? salamanderTunes().get(take.path.split(/[\\/]/).pop()!) : undefined;
  if (listed !== undefined) {
    // The piano's bass is too inharmonic to measure simply; its own retuned SFZ knows better.
    // From C3 up, the fundamental is clear: tune it exactly, to agree with the other instruments.
    pitch = { midi: listed, base: Math.round(listed) };
    if (listed >= 47.5) pitch.midi = refinePitch(mono, srcRate, onset + Math.round(settle * srcRate), listed);
  } else {
    pitch = measurePitch(mono, srcRate, onset, midiOf(take.note), settle);
    if (pitch) pitch.midi = refinePitch(mono, srcRate, onset + Math.round(settle * srcRate), pitch.midi);
  }
  if (!pitch) {
    console.warn(`  ${take.path}: no clear pitch, skipped`);
    return null;
  }
  const rate = spec.rate(pitch.base);
  const keep = spec.sustain ? mono.length : Math.min(mono.length, onset + Math.ceil(((spec.seconds?.(pitch.base) ?? 3) + 0.1) * srcRate));
  let x = resample(mono.subarray(onset, keep), srcRate, rate);
  const block = Math.round(0.01 * rate);
  // A soft bowed or blown take may swell for a second before it speaks; start where it reaches
  // a third of its steady level, so a note sounds when it is written.
  let fadeIn = Math.round(0.002 * rate);
  if (spec.sustain) {
    const env0 = envelope(x, block);
    const steady = Array.from(env0).sort((a, b) => a - b)[Math.floor(env0.length * 0.6)];
    let b = 0;
    while (b < env0.length && env0[b] < steady * 0.3) b++;
    const cut = b * block - Math.round(0.03 * rate);
    if (cut > Math.round(0.08 * rate)) {
      x = x.slice(cut);
      fadeIn = Math.round(0.03 * rate);
    }
  }
  // A short fade-in hides whatever preceded the onset.
  for (let i = 0; i < fadeIn; i++) x[i] *= i / fadeIn;

  const env = envelope(x, block);
  let peakBlock = 0;
  for (let b = 0; b < env.length; b++) if (env[b] > env[peakBlock]) peakBlock = b;
  const peak = env[peakBlock];

  let pcm: Float64Array;
  let loopStart = 0;
  let loopEnd = 0;
  let decay = 0;
  let match = 0;
  let loudness: number;
  if (spec.sustain) {
    // The steady part: blocks within 3 dB... of the typical level, after the note has settled.
    const sorted = Array.from(env).filter((v) => v > peak * 0.1).sort((a, b) => a - b);
    const typical = sorted[Math.floor(sorted.length * 0.6)];
    const settle = Math.round((spec.settle ?? 0.3) * rate);
    let first = Math.ceil(settle / block);
    // Soft takes swell slowly; start looping by 0.7 s anyway and level the loop (below).
    const latest = Math.ceil(Math.max(settle, 0.7 * rate) / block);
    while (first < latest && env[first] < typical * 0.75) first++;
    let last = env.length - 1;
    while (last > first && env[last] < typical * 0.7) last--;
    const steadyEnd = (last - 5) * block;
    const L = Math.round((spec.loop ?? 0.8) * rate);
    let start = first * block;
    if (start + L > steadyEnd) start = Math.max(settle, steadyEnd - L);
    if (start + L > x.length - 8) {
      console.warn(`  ${take.path}: too short to loop, skipped`);
      return null;
    }
    // Find the start and end whose approaches match best, so the seam keeps the waveform and the
    // vibrato in step: compare 50 ms leading into each.
    const w = Math.round(0.05 * rate);
    const span = Math.round(0.12 * rate);
    let bestStart = start;
    let bestEnd = start + L;
    let bestC = -2;
    for (let st = start; st <= start + Math.round(0.15 * rate) && st + L <= steadyEnd; st += Math.round(0.025 * rate)) {
      for (let e = Math.max(st + w + 1, st + L - span); e <= Math.min(x.length - 4, st + L + span / 2, steadyEnd + span); e++) {
        const c = corr(x, st, e, w);
        if (c > bestC) {
          bestC = c;
          bestStart = st;
          bestEnd = e;
        }
      }
    }
    loopStart = bestStart;
    loopEnd = bestEnd;
    match = bestC;
    const len = loopEnd - loopStart;
    const xf = Math.min(Math.round(0.3 * len), Math.round(0.12 * rate), loopStart);
    const out = x.slice(0, loopEnd);
    // Ramp the loop's level so it ends as loud as it starts: a swell would pump on every pass.
    const rms = (a: number, b: number) => {
      let s = 0;
      for (let i = a; i < b; i++) s += x[i] * x[i];
      return Math.sqrt(s / Math.max(1, b - a));
    };
    const probe = Math.round(0.08 * rate);
    const ratio = rms(loopStart, loopStart + probe) / Math.max(1e-9, rms(loopEnd - probe, loopEnd));
    for (let i = loopStart; i < loopEnd; i++) out[i] = x[i] * ratio ** ((i - loopStart) / len);
    for (let j = 0; j < xf; j++) {
      const t = (j + 0.5) / xf;
      const [a, b] = bestC > 0.7 ? [1 - t, t] : [Math.cos((t * Math.PI) / 2), Math.sin((t * Math.PI) / 2)];
      out[loopEnd - xf + j] = out[loopEnd - xf + j] * a + x[loopStart - xf + j] * b;
    }
    pcm = out;
    let s = 0;
    for (let i = loopStart; i < loopEnd; i++) s += out[i] * out[i];
    loudness = Math.sqrt(s / len);
  } else {
    // Ring until the sound is 60 dB down, or for `seconds`.
    const maxLen = Math.round((spec.seconds?.(pitch.base) ?? 3) * rate);
    let end = env.length - 1;
    for (let b = peakBlock; b < env.length; b++) {
      if (env[b] < peak * 0.001) {
        end = b;
        break;
      }
    }
    let n = Math.min(maxLen, (end + 1) * block, x.length);
    const out = x.slice(0, n);
    const head = Math.min(n, Math.round(0.5 * rate));
    let s = 0;
    for (let i = 0; i < head; i++) s += out[i] * out[i];
    loudness = Math.sqrt(s / head);
    if (spec.tailLoop && n >= maxLen - 1) {
      // Loop the last stretch with its decay taken out; the player puts the decay back.
      const L = Math.round(0.5 * rate);
      loopEnd = n;
      loopStart = n - L;
      const b0 = Math.floor((loopStart - L) / block);
      const b1 = Math.floor(loopEnd / block) - 1;
      // Least-squares slope of log level.
      let sx = 0, sy = 0, sxx = 0, sxy = 0, cnt = 0;
      for (let b = b0; b <= b1; b++) {
        const t = (b * block) / rate;
        const y = Math.log(env[b] + 1e-12);
        sx += t; sy += y; sxx += t * t; sxy += t * y; cnt++;
      }
      const slope = (cnt * sxy - sx * sy) / (cnt * sxx - sx * sx);
      decay = Math.max(0, -slope);
      const xf = Math.round(0.15 * rate);
      const flat = (i: number) => x[i] * Math.exp((decay * (i - loopStart)) / rate);
      for (let i = loopStart; i < loopEnd; i++) out[i] = flat(i);
      for (let j = 0; j < xf; j++) {
        const t = (j + 0.5) / xf;
        const i = loopEnd - xf + j;
        out[i] = flat(i) * Math.cos((t * Math.PI) / 2) + flat(loopStart - xf + j) * Math.sin((t * Math.PI) / 2);
      }
    } else {
      // Fade the cut.
      const fade = Math.min(n, Math.max(Math.round(0.05 * rate), Math.round(n * 0.15)));
      for (let j = 0; j < fade; j++) out[n - 1 - j] *= 0.5 - 0.5 * Math.cos((Math.PI * j) / fade);
    }
    pcm = out;
    n = out.length;
  }
  return { take, root: pitch.midi, rate, pcm, loopStart, loopEnd, decay, loudness, match, lo: 0, hi: 127, velHi: 127 };
}

/* ------------------------------------------------------------------ build */

function build(spec: Spec): void {
  const list = takes(spec);
  if (!list.length) {
    console.warn(`${spec.name}: no source files; run with --fetch`);
    return;
  }
  let zones = list.map((t) => prepare(spec, t)).filter((z): z is Zone => z !== null);

  // Ensembles: a lower tier only fills in below the range of the tiers above it.
  const tiers = [...new Set(zones.map((z) => z.take.tier ?? 0))].sort((a, b) => a - b);
  let floor = Infinity;
  const kept: Zone[] = [];
  for (const tier of tiers) {
    const these = zones.filter((z) => (z.take.tier ?? 0) === tier && z.root < floor - 1.5);
    kept.push(...these);
    for (const z of these) floor = Math.min(floor, z.root);
  }
  zones = kept;

  if (spec.spacing) {
    const thinned: Zone[] = [];
    for (let layer = 0; layer < spec.layers.length; layer++) {
      let last = -Infinity;
      for (const z of zones.filter((z) => z.take.layer === layer).sort((a, b) => a.root - b.root)) {
        if (z.root - last >= spec.spacing - 0.5) {
          thinned.push(z);
          last = z.root;
        }
      }
    }
    zones = thinned;
  }

  // Key ranges, per layer: split halfway between neighbouring roots.
  for (let layer = 0; layer < spec.layers.length; layer++) {
    const these = zones.filter((z) => z.take.layer === layer).sort((a, b) => a.root - b.root);
    these.forEach((z, i) => {
      z.lo = i === 0 ? 0 : these[i - 1].hi + 1;
      z.hi = i === these.length - 1 ? 127 : Math.max(z.lo, Math.floor((z.root + these[i + 1].root) / 2));
      z.velHi = Math.round(spec.layers[layer] * 127);
    });
  }

  // Level: every layer to the same loudness (velocity then scales it), and its notes to the
  // layer's typical loudness as far as `evenness` says.
  const TARGET = 0.28;
  const evenness = spec.evenness ?? 1;
  const gains = new Map<Zone, number>();
  for (let layer = 0; layer < spec.layers.length; layer++) {
    const these = zones.filter((z) => z.take.layer === layer);
    const sorted = these.map((z) => z.loudness).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    for (const z of these) gains.set(z, (TARGET / median) * (median / z.loudness) ** evenness);
  }

  zones.sort((a, b) => a.take.layer - b.take.layer || a.root - b.root);
  const parts: Uint8Array[] = [];
  const table = new DataView(new ArrayBuffer(zones.length * ZONE_BYTES));
  let offset = 0;
  let worst = Infinity;
  zones.forEach((z, i) => {
    let peak = 0;
    for (const v of z.pcm) peak = Math.max(peak, Math.abs(v));
    const scale = 32000 / peak;
    const pcm = new Int16Array(z.pcm.length);
    for (let j = 0; j < pcm.length; j++) pcm[j] = Math.round(z.pcm[j] * scale);
    const coefs = fitPredictors(pcm);
    const snrOf = (data: Uint8Array, bits: Bits) => {
      const back = new Int16Array(pcm.length);
      decode(data, pcm.length, coefs, back, 0, bits);
      let sig = 0, err = 0;
      for (let j = 0; j < pcm.length; j++) {
        sig += pcm[j] * pcm[j];
        err += (pcm[j] - back[j]) ** 2;
      }
      return 10 * Math.log10(sig / Math.max(1, err));
    };
    // 3-bit frames where they still code cleanly (tonal, low sounds); 4-bit for the rest.
    let bits: Bits = 3;
    let data = encode(pcm, coefs, 3);
    let snr = snrOf(data, 3);
    if (snr < MIN_SNR_3BIT) {
      bits = 4;
      data = encode(pcm, coefs, 4);
      snr = snrOf(data, 4);
    }
    worst = Math.min(worst, snr);

    const o = i * ZONE_BYTES;
    table.setFloat32(o, z.root, true);
    table.setFloat32(o + 4, gains.get(z)! / scale, true);
    table.setFloat32(o + 8, z.decay, true);
    table.setUint32(o + 12, z.rate, true);
    table.setUint32(o + 16, pcm.length, true);
    table.setUint32(o + 20, z.loopEnd > z.loopStart ? z.loopStart : 0, true);
    table.setUint32(o + 24, offset, true);
    table.setUint8(o + 28, z.lo);
    table.setUint8(o + 29, z.hi);
    table.setUint8(o + 30, z.velHi);
    table.setUint8(o + 31, (z.loopEnd > z.loopStart ? 1 : 0) | (bits === 3 ? 2 : 0));
    for (let k = 0; k < 32; k++) table.setInt16(o + 32 + 2 * k, coefs[k], true);
    parts.push(data);
    offset += data.length;
    const name = z.take.path.split(/[\\/]/).pop();
    const loop = z.loopEnd > z.loopStart ? ` loop ${(z.loopStart / z.rate).toFixed(2)}-${(z.loopEnd / z.rate).toFixed(2)}s${z.match ? ` match ${z.match.toFixed(2)}` : ''}` : '';
    console.log(`  ${name}  root ${z.root.toFixed(2)} keys ${z.lo}-${z.hi} vel<=${z.velHi}  ${(pcm.length / z.rate).toFixed(2)}s @${z.rate}${loop}${z.decay ? ` decay ${z.decay.toFixed(2)}` : ''}  ${bits}-bit snr ${snr.toFixed(1)} dB`);
  });

  const head = new DataView(new ArrayBuffer(HEADER_BYTES));
  for (let k = 0; k < 4; k++) head.setUint8(k, BANK_MAGIC.charCodeAt(k));
  head.setUint16(4, zones.length, true);
  head.setUint16(6, 1, true);
  const dataStart = HEADER_BYTES + zones.length * ZONE_BYTES;
  head.setUint32(8, dataStart, true);
  head.setUint32(12, dataStart + offset, true);
  const file = new Uint8Array(dataStart + offset);
  file.set(new Uint8Array(head.buffer), 0);
  file.set(new Uint8Array(table.buffer), HEADER_BYTES);
  let at = dataStart;
  for (const p of parts) {
    file.set(p, at);
    at += p.length;
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${spec.name}.bin`), file);
  console.log(`${spec.name}: ${zones.length} zones, ${(file.length / 1024).toFixed(0)} KiB, worst SNR ${worst.toFixed(1)} dB`);
}

/* ------------------------------------------------------------------- main */

const args = process.argv.slice(2);
const fetchFirst = args.includes('--fetch');
const names = args.filter((a) => !a.startsWith('--'));
const chosen = names.length ? SPECS.filter((s) => names.includes(s.name)) : SPECS;
if (fetchFirst) await fetchSources(chosen);
else for (const spec of chosen) build(spec);
