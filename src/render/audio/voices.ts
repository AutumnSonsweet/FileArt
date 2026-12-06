/**
 * Instrument voices. Each renders one note, mono, into a scratch buffer and returns its length.
 * A rendered WAV must be identical in every browser, so this uses the deterministic functions
 * in math.ts rather than Math.sin, Math.exp and friends, whose last bits vary between engines.
 */

import { Rng, mix } from '../../core/rng.ts';
import type { Kit, Patch } from '../../core/types.ts';
import type { Bank } from './bank.ts';
import { cos, exp, exp2, pow, sin, tan } from './math.ts';
import { renderSampled, sampledLength } from './sampler.ts';

export const SR = 44100;
const TWO_PI = 2 * Math.PI;

export function frequency(pitch: number): number {
  return 440 * exp2((pitch - 69) / 12);
}

/** Grows on demand and is reused between notes. */
export class Scratch {
  buf = new Float32Array(SR * 4);
  inc = new Float32Array(SR * 4);
  /** Rendered drum hits, a few takes per instrument, reused like a sampler's round robin. */
  hits = new Map<string, Float32Array>();

  ensure(n: number): void {
    if (this.buf.length >= n) return;
    const size = Math.max(n, this.buf.length * 2);
    this.buf = new Float32Array(size);
    this.inc = new Float32Array(size);
  }
}

/* --------------------------------------------------------------- tables */

const TABLE = 4096;
const SINE = new Float32Array(TABLE + 1);
for (let i = 0; i <= TABLE; i++) SINE[i] = sin((TWO_PI * i) / TABLE);

/** Sine of a phase in cycles, from a table. */
function sin1(ph: number): number {
  const x = (ph - Math.floor(ph)) * TABLE;
  const i = x | 0;
  return SINE[i] + (SINE[i + 1] - SINE[i]) * (x - i);
}

/** One cycle of a waveform with the given harmonic levels, for table oscillators. */
function wavetable(levels: ReadonlyArray<readonly [harmonic: number, level: number]>): Float32Array {
  const t = new Float32Array(TABLE + 1);
  for (const [h, a] of levels) for (let i = 0; i <= TABLE; i++) t[i] += a * SINE[(i * h) % TABLE];
  return t;
}

function lookup(t: Float32Array, ph: number): number {
  const x = (ph - Math.floor(ph)) * TABLE;
  const i = x | 0;
  return t[i] + (t[i + 1] - t[i]) * (x - i);
}

function polyBlep(t: number, dt: number): number {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

/** Seconds a slide takes to reach the written pitch. */
const GLIDE = 0.09;

/** Per-sample phase increments, with a slide into the note and optional delayed vibrato. */
function increments(inc: Float32Array, len: number, freq: number, p: Patch, slide: number): void {
  const dt = freq / SR;
  const depth = p.vibrato ?? 0;
  const glide = Math.round(GLIDE * SR);
  const rate = (p.vibratoRate ?? 5.5) / SR;
  const delay = Math.round((p.vibratoDelay ?? 0.2) * SR);
  const ramp = 0.3 * SR;
  for (let i = 0; i < len; i++) {
    let f = dt;
    if (slide && i < glide) {
      const u = i / glide;
      f *= exp2((slide * (1 - u) * (1 - u)) / 12);
    }
    if (depth && i >= delay) f *= 1 + 0.0578 * Math.min(1, (i - delay) / ramp) * depth * sin1(rate * i);
    inc[i] = f;
  }
}

function oscillator(s: Scratch, len: number, freq: number, p: Patch, rng: Rng, slide: number): void {
  const { buf, inc } = s;
  increments(inc, len, freq, p, slide);
  switch (p.wave) {
    case 'sine': {
      let ph = 0;
      for (let i = 0; i < len; i++) {
        buf[i] = sin1(ph);
        ph += inc[i];
      }
      break;
    }
    case 'triangle': {
      let ph = 0.25;
      for (let i = 0; i < len; i++) {
        buf[i] = ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph;
        ph += inc[i];
        if (ph >= 1) ph -= 1;
      }
      break;
    }
    case 'saw': {
      let ph = 0;
      for (let i = 0; i < len; i++) {
        buf[i] = 2 * ph - 1 - polyBlep(ph, inc[i]);
        ph += inc[i];
        if (ph >= 1) ph -= 1;
      }
      break;
    }
    case 'pulse': {
      const duty = p.duty ?? 0.5;
      const dc = 2 * duty - 1;
      let ph = 0;
      for (let i = 0; i < len; i++) {
        const dt = inc[i];
        let v = ph < duty ? 1 : -1;
        v += polyBlep(ph, dt);
        v -= polyBlep(ph >= duty ? ph - duty : ph - duty + 1, dt);
        buf[i] = (v - dc) * 0.8;
        ph += dt;
        if (ph >= 1) ph -= 1;
      }
      break;
    }
    case 'supersaw': {
      const count = 5;
      const spread = p.detune ?? 14;
      buf.fill(0, 0, len);
      for (let v = 0; v < count; v++) {
        const ratio = exp2((spread * (v / (count - 1) - 0.5) * 2) / 1200);
        let ph = rng.float();
        for (let i = 0; i < len; i++) {
          const dt = inc[i] * ratio;
          buf[i] += 2 * ph - 1 - polyBlep(ph, dt);
          ph += dt;
          if (ph >= 1) ph -= 1;
        }
      }
      for (let i = 0; i < len; i++) buf[i] *= 0.45;
      break;
    }
    case 'fm': {
      const ratio = p.ratio ?? 1;
      const peak = p.index ?? 1.5;
      const fall = exp(-1 / ((p.indexDecay ?? 0.4) * SR));
      let index = peak;
      let pc = 0;
      let pm = 0;
      for (let i = 0; i < len; i++) {
        buf[i] = sin1(pc + ((index + 0.15 * peak) * sin1(pm)) / TWO_PI);
        index *= fall;
        pc += inc[i];
        pm += inc[i] * ratio;
        if (pc >= 1) pc -= 1;
        if (pm >= 1) pm -= Math.floor(pm);
      }
      break;
    }
    case 'flute': {
      // A soft, nearly pure tone with a little breath that is strongest as the note speaks.
      const table = FLUTE;
      const breath = p.breath ?? 0.3;
      const speak = 0.08 * SR;
      let ph = 0;
      let lp = 0;
      let bp = 0;
      for (let i = 0; i < len; i++) {
        lp += 0.2 * (rng.float() * 2 - 1 - lp);
        bp += 0.5 * (lp - bp);
        const chiff = i < speak ? 1 - i / speak : 0;
        buf[i] = lookup(table, ph) + breath * (lp - bp) * (0.35 + 1.4 * chiff);
        ph += inc[i];
      }
      break;
    }
    default:
      throw new Error(`No oscillator for ${p.wave}`);
  }
}

const FLUTE = wavetable([[1, 1], [2, 0.18], [3, 0.08], [4, 0.02]]);

/** Zavalishin state-variable low-pass, coefficients refreshed every 32 samples. */
function lowpass(buf: Float32Array, len: number, p: Patch): void {
  if (!p.cutoff) return;
  const k = 1 / (p.resonance ?? 0.75);
  const env = p.filterEnv ?? 0;
  const fall = exp(-32 / ((p.filterDecay ?? 0.3) * SR));
  let open = env;
  let ic1 = 0;
  let ic2 = 0;
  let a1 = 0;
  let a2 = 0;
  let a3 = 0;
  for (let i = 0; i < len; i++) {
    // Without a filter envelope the coefficients never change.
    if ((i & 31) === 0 && (i === 0 || open > 1e-4)) {
      const fc = Math.min(SR * 0.45, p.cutoff * (1 + open));
      const g = tan((Math.PI * fc) / SR);
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
      a3 = g * a2;
      open *= fall;
    }
    const v3 = buf[i] - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    buf[i] = v2;
  }
}

/** ADSR with exponential segments; ends with a short fade so notes never click. */
function envelope(buf: Float32Array, len: number, seconds: number, p: Patch): void {
  const attack = Math.max(1, Math.round((p.attack ?? 0.005) * SR));
  const sustain = p.sustain ?? 0.8;
  const decayK = exp(-4 / ((p.decay ?? 0.3) * SR));
  const releaseK = exp(-5 / ((p.release ?? 0.05) * SR));
  const noteOff = Math.round(seconds * SR);
  const steps = p.chip ? 15 : 0;
  let level = 0;
  let fall = 1;
  for (let i = 0; i < len; i++) {
    if (i < noteOff) {
      if (i < attack) level = i / attack;
      else {
        level = sustain + (1 - sustain) * fall;
        fall *= decayK;
      }
    } else level *= releaseK;
    buf[i] *= steps ? Math.round(level * steps) / steps : level;
  }
  fadeTail(buf, len);
}

function fadeTail(buf: Float32Array, len: number): void {
  const n = Math.min(len, 96);
  for (let i = 0; i < n; i++) buf[len - 1 - i] *= i / n;
}

/** Damper after note-off. */
function damp(buf: Float32Array, len: number, seconds: number, release: number): void {
  const off = Math.round(seconds * SR);
  const k = exp(-5 / (release * SR));
  let level = 1;
  for (let i = off; i < len; i++) {
    level *= k;
    buf[i] *= level;
  }
  fadeTail(buf, len);
}

/**
 * Karplus-Strong string with a fractional delay, tuned to within a cent. A slide shortens the
 * delay line as the note sounds, the way a finger moves along a string.
 */
function pluck(s: Scratch, len: number, freq: number, seconds: number, vel: number, p: Patch, rng: Rng, slide: number): void {
  const { buf } = s;
  const start = slide ? exp2(slide / 12) : 1;
  const glide = Math.round(GLIDE * 1.4 * SR);
  const first = SR / (freq * start) - 0.5;
  const size = Math.ceil(Math.max(first, SR / freq)) + 4;
  const ring = new Float32Array(size);
  const bright = (p.brightness ?? 0.5) * (0.6 + 0.4 * vel);
  const smooth = 0.08 + 0.85 * bright;
  const loss = exp((-3 * Math.LN10) / ((p.decay ?? 2) * freq));
  const excite = Math.floor(first);
  let lp = 0;
  let prev = 0;
  for (let i = 0; i < len; i++) {
    let y: number;
    if (i <= excite) {
      lp += smooth * (rng.float() * 2 - 1 - lp);
      y = lp;
    } else {
      let delay = SR / freq - 0.5;
      if (slide && i < glide) {
        const u = i / glide;
        delay = SR / (freq * exp2((slide * (1 - u) * (1 - u)) / 12)) - 0.5;
      }
      // Sliding up, the string starts short and lengthens: early on it can ask for a sample from before the pluck.
      const at = Math.max(0, i - delay);
      const n = Math.floor(at);
      const frac = at - n;
      const a = ring[n % size];
      const b = ring[(n + 1) % size];
      const delayed = a + (b - a) * frac;
      y = loss * 0.5 * (delayed + prev);
      prev = delayed;
    }
    ring[i % size] = y;
    buf[i] = y * 1.6;
  }
  damp(buf, len, seconds, p.release ?? 0.12);
}

interface Partial {
  f: number;
  amp: number;
  t60: number;
}

/**
 * A bank of decaying resonators, one per partial, rung by an impulse. Four run side by side in
 * one loop, which keeps the processor busy while each waits on its own feedback.
 */
function resonate(buf: Float32Array, len: number, partials: Partial[]): void {
  const live = partials.filter((q) => q.f < SR * 0.45 && q.amp !== 0).sort((a, b) => b.t60 - a.t60);
  const k = RESONATORS;
  for (let g = 0; g < live.length; g += 4) {
    k.fill(0);
    let end = 2;
    for (let j = 0; j < 4 && g + j < live.length; j++) {
      const q = live[g + j];
      const w = (TWO_PI * q.f) / SR;
      const r = exp(-6.9078 / (q.t60 * SR));
      k[j] = 2 * r * cos(w);
      k[4 + j] = r * r;
      k[8 + j] = q.amp * r * sin(w);
      // Past its T60 a partial is inaudible under the others.
      end = Math.max(end, Math.min(len, Math.ceil(q.t60 * SR)));
    }
    resonate4(buf, end, k[0], k[1], k[2], k[3], k[4], k[5], k[6], k[7], k[8], k[9], k[10], k[11]);
  }
}

/** Coefficients and first outputs of four resonators: c[4], r squared[4], y1[4]. */
const RESONATORS = new Float64Array(12);

function resonate4(
  buf: Float32Array, end: number, c0: number, c1: number, c2: number, c3: number,
  q0: number, q1: number, q2: number, q3: number, a1: number, b1: number, d1: number, e1: number,
): void {
  let a2 = 0;
  let b2 = 0;
  let d2 = 0;
  let e2 = 0;
  buf[1] += a1 + b1 + d1 + e1;
  for (let i = 2; i < end; i++) {
    const a = c0 * a1 - q0 * a2;
    const b = c1 * b1 - q1 * b2;
    const d = c2 * d1 - q2 * d2;
    const e = c3 * e1 - q3 * e2;
    buf[i] += a + b + d + e;
    a2 = a1; a1 = a;
    b2 = b1; b1 = b;
    d2 = d1; d1 = d;
    e2 = e1; e1 = e;
  }
}

/** A piano-like tone: a bank of decaying, slightly inharmonic partials plus a hammer knock. */
function piano(s: Scratch, len: number, freq: number, seconds: number, vel: number, p: Patch, rng: Rng): void {
  const { buf } = s;
  buf.fill(0, 0, len);
  const bright = (p.brightness ?? 0.5) * (0.5 + 0.5 * vel);
  const t60 = Math.min(9, Math.max(0.9, 2.4 * pow(261.6 / freq, 0.65) + 0.6));
  const inharm = 0.00015;
  let total = 0;
  const partials: Partial[] = [];
  for (let k = 1; k <= 12; k++) {
    const fk = k * freq * Math.sqrt(1 + inharm * k * k);
    if (fk > Math.min(SR * 0.45, 11000)) break;
    const amp = exp(-(k - 1) * (0.75 - 0.5 * bright)) / k;
    total += amp;
    // Partials 60 dB below the fundamental are not worth their time.
    if (amp < 1e-3) continue;
    const strings = k <= 3 ? [1, 1.0008] : [1];
    for (const detune of strings) partials.push({ f: fk * detune, amp: amp / strings.length, t60: t60 / (1 + 0.5 * (k - 1)) });
  }
  resonate(buf, len, partials);
  const norm = 0.9 / total;
  const knock = Math.min(len, Math.round(0.008 * SR));
  let lp = 0;
  for (let i = 0; i < len; i++) {
    buf[i] *= norm;
    if (i < knock) {
      lp += 0.25 * (rng.float() * 2 - 1 - lp);
      buf[i] += lp * 0.12 * vel * (1 - i / knock);
    }
  }
  const attack = Math.round(0.0015 * SR);
  for (let i = 0; i < attack && i < len; i++) buf[i] *= i / attack;
  damp(buf, len, seconds, p.release ?? 0.2);
}

/** Marimba bars: fundamental, a strong fourth partial and a faint tenth. */
const MALLET: NonNullable<Patch['partials']> = [[1, 1, 1], [3.93, 0.32, 3.5], [9.2, 0.09, 8]];

/** Struck or plucked modes: marimba, music box, kalimba, bells, depending on the partials. */
function modal(s: Scratch, len: number, freq: number, seconds: number, vel: number, p: Patch, rng: Rng): void {
  const { buf } = s;
  buf.fill(0, 0, len);
  const bright = (p.brightness ?? 0.5) * (0.55 + 0.45 * vel);
  const base = (p.decay ?? 1.2) * Math.min(2.2, Math.max(0.35, Math.sqrt(523 / freq)));
  let total = 0;
  const partials = (p.partials ?? MALLET).map(([ratio, level, factor], k) => {
    const amp = k === 0 ? level : level * (0.35 + 1.3 * bright);
    total += amp;
    return { f: freq * ratio, amp, t60: base / factor };
  });
  resonate(buf, len, partials);
  const norm = 1 / Math.max(0.6, total);
  const click = Math.min(len, Math.round(0.004 * SR));
  const level = (p.click ?? 0.15) * vel;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    buf[i] *= norm;
    if (i < click) {
      lp += 0.5 * (rng.float() * 2 - 1 - lp);
      buf[i] += lp * level * (1 - i / click);
    }
  }
  const attack = Math.round(0.001 * SR);
  for (let i = 0; i < attack && i < len; i++) buf[i] *= i / attack;
  damp(buf, len, seconds, p.release ?? 0.3);
}

const FOOTAGE = [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8];

/** Tonewheel organ: drawbar harmonics from a table, a key click and a soft percussion. */
function organ(s: Scratch, len: number, freq: number, seconds: number, p: Patch, rng: Rng, slide: number): void {
  const { buf, inc } = s;
  const bars = p.drawbars ?? [0, 8, 6, 4, 0, 2, 0, 0, 0];
  // The table holds one cycle of the 16' sub-octave, so every footage is a whole harmonic.
  const levels: Array<[number, number]> = [];
  let total = 0;
  FOOTAGE.forEach((ratio, i) => {
    const level = (bars[i] ?? 0) / 8;
    if (level && freq * ratio < SR * 0.42) {
      levels.push([Math.round(ratio * 2), level]);
      total += level;
    }
  });
  const table = wavetable(levels.map(([h, a]) => [h, a / Math.max(1, total)] as const));
  increments(inc, len, freq / 2, p, slide);
  const perc = p.click ?? 0;
  const percK = exp(-1 / (0.25 * SR));
  let percLevel = perc;
  const click = Math.round(0.003 * SR);
  let ph = 0;
  let pp = 0;
  for (let i = 0; i < len; i++) {
    let v = lookup(table, ph);
    if (perc) {
      v += percLevel * sin1(pp * 3) * 0.5;
      percLevel *= percK;
    }
    if (i < click) v += (rng.float() * 2 - 1) * 0.06 * (1 - i / click);
    buf[i] = v * 1.4;
    ph += inc[i];
    pp += inc[i] * 2;
  }
  envelope(buf, len, seconds, { ...p, attack: 0.004, sustain: 1, decay: 1, release: p.release ?? 0.06, chip: false });
}

function epianoT60(freq: number): number {
  return Math.min(6, Math.max(1.2, 3.2 * Math.sqrt(261.6 / freq)));
}

/** A tine piano: two-operator FM that mellows as it rings, with a bell-like tine at the onset. */
function epiano(s: Scratch, len: number, freq: number, seconds: number, vel: number, p: Patch): void {
  const { buf } = s;
  const bright = (p.brightness ?? 0.5) * (0.45 + 0.55 * vel);
  const t60 = epianoT60(freq);
  const decayK = exp(-6.9078 / (t60 * SR));
  const indexK = exp(-1 / (0.35 * SR));
  const tineK = exp(-1 / (0.045 * SR));
  const dt = freq / SR;
  let index = 0.4 + 2.6 * bright;
  let tine = 0.25 * bright;
  let amp = 1;
  let pc = 0;
  const tineEnd = Math.min(len, Math.round(0.35 * SR));
  for (let i = 0; i < len; i++) {
    const mod = sin1(pc) * index;
    buf[i] = amp * (sin1(pc + mod / TWO_PI) * 0.8 + (i < tineEnd ? tine * sin1(pc * 14.1) : 0));
    pc += dt;
    amp *= decayK;
    index = 0.35 + (index - 0.35) * indexK;
    tine *= tineK;
  }
  const attack = Math.round(0.002 * SR);
  for (let i = 0; i < attack && i < len; i++) buf[i] *= i / attack;
  damp(buf, len, seconds, p.release ?? 0.25);
}

/* ------------------------------------------------------------------ drums */

function noiseSource(kit: Kit, rng: Rng, clock: number): () => number {
  if (kit !== 'chip') return () => rng.float() * 2 - 1;
  // NES-style 15-bit LFSR, clocked slower than the sample rate.
  let reg = 1;
  let phase = 0;
  let out = 1;
  const step = clock / SR;
  return () => {
    phase += step;
    while (phase >= 1) {
      phase -= 1;
      const bit = (reg ^ (reg >> 1)) & 1;
      reg = (reg >> 1) | (bit << 14);
      out = reg & 1 ? 1 : -1;
    }
    return out;
  };
}

/** A two-pole band-pass on noise, the core of every hand-percussion sound below. */
function bandNoise(rng: Rng, centre: number, q: number): () => number {
  const w = (TWO_PI * centre) / SR;
  const r = exp(-w / (2 * q));
  const c = 2 * r * cos(w);
  let y1 = 0;
  let y2 = 0;
  return () => {
    const y = (1 - r) * (rng.float() * 2 - 1) + c * y1 - r * r * y2;
    y2 = y1;
    y1 = y;
    return y;
  };
}

function drum(s: Scratch, kit: Kit, gm: number, rng: Rng): number {
  const chip = kit === 'chip';
  const soft = kit === 'soft' || kit === 'brush';
  const fill = (seconds: number, f: (t: number) => number): number => {
    const len = Math.round(seconds * SR);
    s.ensure(len);
    const out = s.buf;
    for (let i = 0; i < len; i++) out[i] = f(i / SR);
    fadeTail(out, len);
    return len;
  };
  const tone = (hz: number, decay: number, level: number) => {
    let ph = 0;
    return fill(decay * 5, (t) => {
      ph += hz / SR;
      return sin1(ph) * exp(-t / decay) * level;
    });
  };

  if (gm === 35 || gm === 36) {
    const gated = kit === 'gated';
    const top = chip ? 180 : soft ? 95 : gated ? 165 : 150;
    const bottom = chip ? 50 : soft ? 48 : 46;
    const decay = chip ? 0.12 : kit === 'brush' ? 0.18 : soft ? 0.24 : 0.32;
    let ph = 0;
    return fill(decay * 2.2, (t) => {
      const f = bottom + (top - bottom) * exp(-t / (chip ? 0.03 : 0.04));
      ph += f / SR;
      const body = chip ? (ph % 1 < 0.5 ? 4 * (ph % 1) - 1 : 3 - 4 * (ph % 1)) : sin1(ph);
      const click = !chip && t < 0.004 ? (rng.float() * 2 - 1) * (1 - t / 0.004) * (soft ? 0.15 : 0.4) : 0;
      return (body * exp(-t / decay) + click) * 1.1;
    });
  }

  if (gm === 38 || gm === 40) {
    if (kit === 'brush') {
      // A swept brush: noise that swells in and fades, dark and soft.
      const band = bandNoise(rng, 3200, 0.7);
      return fill(0.42, (t) => band() * 1.3 * Math.min(1, t / 0.018) * exp(-t / 0.13));
    }
    const noise = noiseSource(kit, rng, chip ? 7000 : SR);
    const gated = kit === 'gated';
    let hp = 0;
    let last = 0;
    let ph = 0;
    const noiseDecay = chip ? 0.09 : soft ? 0.11 : 0.15;
    return fill(gated ? 0.3 : noiseDecay * 4, (t) => {
      const n = noise();
      hp = 0.82 * (hp + n - last);
      last = n;
      ph += 190 / SR;
      const body = sin1(ph) * exp(-t / 0.06) * 0.5;
      // The 80s gate: a dense tail held level, then shut.
      const env = gated ? (t < 0.2 ? 0.75 + 0.25 * exp(-t / 0.03) : Math.max(0, 1 - (t - 0.2) / 0.03)) : exp(-t / noiseDecay);
      return body + (soft ? 0.45 : 0.7) * (chip ? n : hp) * env;
    });
  }

  if (gm === 37) {
    // Side stick: a short wooden knock.
    const band = bandNoise(rng, 1800, 3);
    let ph = 0;
    return fill(0.08, (t) => {
      ph += 820 / SR;
      return (sin1(ph) * 0.5 + band() * 3) * exp(-t / 0.018);
    });
  }

  if (gm === 39) {
    let hp = 0;
    let last = 0;
    return fill(0.35, (t) => {
      const n = rng.float() * 2 - 1;
      hp = 0.7 * (hp + n - last);
      last = n;
      const burst = t < 0.03 ? exp(-((t * 1000) % 10) / 2.2) : exp(-(t - 0.03) / 0.09);
      return hp * burst * 0.9;
    });
  }

  if (gm === 41 || gm === 43 || gm === 45 || gm === 47 || gm === 48 || gm === 50) {
    const hz = { 41: 82, 43: 98, 45: 117, 47: 139, 48: 165, 50: 196 }[gm]!;
    let ph = 0;
    return fill(0.9, (t) => {
      ph += (hz * (1 + 0.5 * exp(-t / 0.05))) / SR;
      return sin1(ph) * exp(-t / (soft ? 0.2 : 0.28)) * 0.9;
    });
  }

  if (gm === 51 || gm === 59) {
    // Ride: a bright ping over a long, quiet wash.
    const band = bandNoise(rng, 7200, 1.2);
    let p1 = 0;
    let p2 = 0;
    const wash = kit === 'brush' ? 0.5 : 0.8;
    return fill(1.4, (t) => {
      p1 += 3120 / SR;
      p2 += 4440 / SR;
      const ping = (sin1(p1) + 0.6 * sin1(p2)) * exp(-t / 0.12) * 0.12;
      return ping + band() * 1.6 * wash * exp(-t / 0.45);
    });
  }

  if (gm === 42 || gm === 44 || gm === 46 || gm === 49 || gm === 57) {
    const open = gm === 46;
    const crash = gm === 49 || gm === 57;
    const noise = noiseSource(kit, rng, 14000);
    const decay = crash ? 1.4 : open ? 0.22 : chip ? 0.03 : 0.045;
    const level = soft ? 0.35 : 0.5;
    let x1 = 0;
    let y1 = 0;
    let y2 = 0;
    const a = soft ? 0.55 : 0.88;
    return fill(decay * 4, (t) => {
      const n = noise();
      y1 = a * (y1 + n - x1);
      x1 = n;
      y2 = a * (y2 + y1) * 0.5 + 0.5 * y1;
      return y2 * level * exp(-t / decay);
    });
  }

  if (gm === 54) {
    // Tambourine: jingles ringing after a slap.
    const band = bandNoise(rng, 8500, 2.5);
    return fill(0.3, (t) => band() * 3 * (0.6 + 0.4 * sin1(38 * t)) * exp(-t / 0.07));
  }

  if (gm === 56) {
    let p1 = 0;
    let p2 = 0;
    return fill(0.35, (t) => {
      p1 += 562 / SR;
      p2 += 845 / SR;
      const sq = (ph: number) => (ph % 1 < 0.5 ? 1 : -1);
      return (sq(p1) + sq(p2)) * 0.18 * exp(-t / 0.07);
    });
  }

  if (gm === 69 || gm === 70 || gm === 82) {
    // Shaker or cabasa: a short, bright hiss with a soft attack.
    const band = bandNoise(rng, gm === 69 ? 6000 : 9000, 1.4);
    const decay = gm === 82 ? 0.05 : 0.035;
    return fill(0.16, (t) => band() * 2.2 * Math.min(1, t / 0.006) * exp(-t / decay));
  }

  if (gm === 75) return tone(2500, 0.022, 0.5);
  if (gm === 76 || gm === 77) {
    // Wood block: two close resonances, quickly damped.
    const hz = gm === 76 ? 980 : 720;
    let p1 = 0;
    let p2 = 0;
    return fill(0.12, (t) => {
      p1 += hz / SR;
      p2 += (hz * 2.71) / SR;
      return (sin1(p1) + 0.35 * sin1(p2)) * exp(-t / 0.028) * 0.55;
    });
  }

  return 0;
}

/** Cymbals keep more of their level when played softly than drums do. */
function drumGain(gm: number, vel: number): number {
  if (gm === 51 || gm === 59) return pow(vel, 0.3);
  if (gm === 42 || gm === 44 || gm === 46 || gm === 49 || gm === 57) return pow(vel, 0.2);
  return 1;
}

/** Four takes of each drum, rendered once per score and chosen by the note's seed. */
function hit(s: Scratch, kit: Kit, gm: number, vel: number, seed: number): number {
  const take = seed & 3;
  const key = `${kit}:${gm}:${take}`;
  let sample = s.hits.get(key);
  if (!sample) {
    const len = drum(s, kit, gm, new Rng(mix(gm, take, 0x5eed)));
    sample = s.buf.slice(0, len);
    s.hits.set(key, sample);
  }
  s.ensure(sample.length);
  const g = drumGain(gm, vel);
  for (let i = 0; i < sample.length; i++) s.buf[i] = sample[i] * g;
  return sample.length;
}

/**
 * Render one note into s.buf and return the number of samples written. A patch with recorded
 * samples in `bank` plays them; otherwise the synthesizer plays the patch.
 */
export function renderVoice(s: Scratch, p: Patch, pitch: number, seconds: number, vel: number, seed: number, slide = 0, bank?: Bank): number {
  const set = p.sampled && bank?.get(p.sampled);
  if (set) {
    s.ensure(sampledLength(set, p, pitch, seconds, SR));
    return renderSampled(s.buf, set, p, pitch, seconds, vel, slide, SR);
  }
  if (p.wave === 'kit') return hit(s, p.kit ?? 'soft', pitch, vel, seed);
  const rng = new Rng(seed);

  const freq = frequency(pitch);
  const ringing = p.wave === 'piano' || p.wave === 'pluck' || p.wave === 'modal' || p.wave === 'epiano';
  const tail = ringing ? (p.release ?? 0.2) : (p.release ?? 0.05);
  let len = Math.max(64, Math.ceil((seconds + tail) * SR));
  // Struck sounds die away on their own; stop computing once they are inaudible.
  if (p.wave === 'modal') len = Math.min(len, Math.ceil(1.3 * (p.decay ?? 1.2) * Math.min(2.2, Math.max(0.35, Math.sqrt(523 / freq))) * SR) + 64);
  if (p.wave === 'epiano') len = Math.min(len, Math.ceil(epianoT60(freq) * SR) + 64);
  if (p.wave === 'pluck') len = Math.min(len, Math.ceil(1.2 * (p.decay ?? 2) * SR) + 64);
  s.ensure(len);
  if (p.wave === 'pluck') pluck(s, len, freq, seconds, vel, p, rng, slide);
  else if (p.wave === 'piano') piano(s, len, freq, seconds, vel, p, rng);
  else if (p.wave === 'modal') modal(s, len, freq, seconds, vel, p, rng);
  else if (p.wave === 'epiano') epiano(s, len, freq, seconds, vel, p);
  else if (p.wave === 'organ') organ(s, len, freq, seconds, p, rng, slide);
  else {
    oscillator(s, len, freq, p, rng, slide);
    lowpass(s.buf, len, p);
    envelope(s.buf, len, seconds, p);
  }
  return len;
}
