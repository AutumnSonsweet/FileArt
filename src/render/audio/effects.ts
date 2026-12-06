import { Rng } from '../../core/rng.ts';
import { cos, exp, hypot, sin } from './math.ts';
import { SR } from './voices.ts';

const COMBS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLPASSES = [556, 441, 341, 225];
const SPREAD = 23;
/** Shorter than every delay line, so a whole block can run through one filter at a time. */
const BLOCK = 128;

/**
 * Freeverb (Jezar at Dreampoint). Reads a mono send and adds the stereo tail to L and R.
 * Runs a block at a time through each filter, which keeps every loop small and fast.
 */
export function reverb(send: Float32Array, L: Float32Array, R: Float32Array, size: number, damp: number): void {
  const feedback = 0.7 + 0.28 * size;
  const d1 = damp * 0.4;
  const d2 = 1 - d1;
  const n = send.length;
  const input = new Float64Array(BLOCK);
  const acc = new Float64Array(BLOCK);
  const outs = [L, R];
  for (let ch = 0; ch < 2; ch++) {
    const offset = ch * SPREAD;
    const combs = COMBS.map((len) => new Float32Array(len + offset));
    const passes = ALLPASSES.map((len) => new Float32Array(len + offset));
    const ci = new Int32Array(combs.length);
    const ai = new Int32Array(passes.length);
    const store = new Float64Array(combs.length);
    const out = outs[ch];
    for (let b0 = 0; b0 < n; b0 += BLOCK) {
      const m = Math.min(BLOCK, n - b0);
      for (let j = 0; j < m; j++) {
        input[j] = send[b0 + j] * 0.015;
        acc[j] = 0;
      }
      for (let c = 0; c < combs.length; c++) {
        const buf = combs[c];
        const len = buf.length;
        let i = ci[c];
        let st = store[c];
        for (let j = 0; j < m; j++) {
          const v = buf[i];
          st = v * d2 + st * d1;
          buf[i] = input[j] + st * feedback;
          if (++i === len) i = 0;
          acc[j] += v;
        }
        ci[c] = i;
        store[c] = st;
      }
      for (let a = 0; a < passes.length; a++) {
        const buf = passes[a];
        const len = buf.length;
        let i = ai[a];
        for (let j = 0; j < m; j++) {
          const b = buf[i];
          const y = acc[j];
          buf[i] = y + b * 0.5;
          if (++i === len) i = 0;
          acc[j] = b - y;
        }
        ai[a] = i;
      }
      for (let j = 0; j < m; j++) out[b0 + j] += acc[j] * 3;
    }
  }
}

/**
 * Ping-pong delay with a darkening feedback path. The echoes go straight into L and R, and a
 * little of them into the reverb send.
 */
export function echo(send: Float32Array, L: Float32Array, R: Float32Array, verb: Float32Array, delay: number, feedback: number): void {
  const n = Math.max(1, Math.round(delay * SR));
  const bl = new Float32Array(n);
  const br = new Float32Array(n);
  let idx = 0;
  let lpl = 0;
  let lpr = 0;
  for (let i = 0; i < send.length; i++) {
    const dl = bl[idx];
    const dr = br[idx];
    lpl += 0.35 * (dl - lpl);
    lpr += 0.35 * (dr - lpr);
    bl[idx] = send[i] + lpr * feedback;
    br[idx] = lpl * feedback;
    L[i] += dl * 0.6;
    R[i] += dr * 0.6;
    verb[i] += (dl + dr) * 0.15;
    if (++idx === n) idx = 0;
  }
}

/** Two cascaded one-pole low-passes, 12 dB per octave. */
export function lowpass(buf: Float32Array, cutoff: number): void {
  const a = 1 - exp((-2 * Math.PI * cutoff) / SR);
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    y1 += a * (buf[i] - y1);
    y2 += a * (y1 - y2);
    buf[i] = y2;
  }
}

/** Vinyl surface: sparse clicks over a quiet, dark hiss. */
export function crackle(L: Float32Array, R: Float32Array, amount: number, seed: number): void {
  const rng = new Rng(seed);
  const rate = (6 * amount) / SR;
  let hiss = 0;
  let pop = 0;
  for (let i = 0; i < L.length; i++) {
    hiss += 0.05 * (rng.float() * 2 - 1 - hiss);
    if (rng.float() < rate) pop = (rng.float() * 2 - 1) * 0.5 * amount;
    const v = hiss * 0.012 * amount + pop;
    pop *= 0.55;
    L[i] += v;
    R[i] += v * 0.9;
  }
}

/** Longest wobble delay, in samples, with room to spare; a power of two. */
const WOBBLE_RING = 1024;

/** Tape wow and flutter: a slowly swaying delay that bends the pitch by a few cents. */
export function wobble(L: Float32Array, R: Float32Array, amount: number): void {
  const n = L.length;
  const base = 0.006 * SR;
  const wow = 0.0018 * SR * Math.min(1, amount);
  const flutter = 0.00012 * SR * Math.min(1, amount);
  // The delay never reaches past the ring, so only the last moments of the input need keeping.
  const ringL = new Float32Array(WOBBLE_RING);
  const ringR = new Float32Array(WOBBLE_RING);
  const mask = WOBBLE_RING - 1;
  // Two sine LFOs as rotating phasors: no trigonometry per sample.
  const rot = (hz: number) => [cos((2 * Math.PI * hz) / SR), sin((2 * Math.PI * hz) / SR)];
  const [wc, ws] = rot(0.55);
  const [fc, fs] = rot(6.3);
  let wx = 1;
  let wy = 0;
  let fx = 1;
  let fy = 0;
  for (let i = 0; i < n; i++) {
    ringL[i & mask] = L[i];
    ringR[i & mask] = R[i];
    const d = base + wow * wy + flutter * fy;
    const w = wx * wc - wy * ws;
    wy = wx * ws + wy * wc;
    wx = w;
    const v = fx * fc - fy * fs;
    fy = fx * fs + fy * fc;
    fx = v;
    if ((i & 4095) === 0) {
      // Renormalize so rounding never lets the phasors drift in size.
      const a = 1 / hypot(wx, wy);
      const b = 1 / hypot(fx, fy);
      wx *= a; wy *= a; fx *= b; fy *= b;
    }
    const at = i - d;
    const k = Math.floor(at);
    if (k < 0) {
      L[i] = 0;
      R[i] = 0;
      continue;
    }
    const f = at - k;
    const k1 = k + 1;
    L[i] = ringL[k & mask] + (ringL[k1 & mask] - ringL[k & mask]) * f;
    R[i] = ringR[k & mask] + (ringR[k1 & mask] - ringR[k & mask]) * f;
  }
}

/** A soft clip like tanh, from + - * / only: flat from |x| = 3, with a smooth knee. */
function saturate(x: number): number {
  if (x >= 3) return 1;
  if (x <= -3) return -1;
  const x2 = x * x;
  return (x * (27 + x2)) / (27 + 9 * x2);
}

/**
 * Bring the mix to about -16 dBFS RMS, warm it with a gentle soft clip when `drive` is set,
 * then limit peaks to -1 dBFS with one block of look-ahead.
 */
export function master(L: Float32Array, R: Float32Array, drive = 0): void {
  const n = L.length;
  const level = () => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += L[i] * L[i] + R[i] * R[i];
    const rms = Math.sqrt(sum / (2 * Math.max(1, n)));
    return rms > 1e-9 ? 0.16 / rms : 1;
  };
  let gain = level();
  if (drive > 0) {
    // Soft-clip the normalized signal: quiet passages pass, peaks round off like tape.
    const k = 1 + 2.5 * drive;
    const norm = 0.5 / saturate(k);
    const inv = 1 / gain;
    for (const ch of [L, R]) {
      for (let i = 0; i < n; i++) {
        const x = ch[i] * gain;
        ch[i] = (x >= 1 ? 1 : x <= -1 ? -1 : saturate(k * x) * norm + x * 0.5) * inv;
      }
    }
    // The clip lifts quiet passages; measure again so every style plays at the same level.
    gain = level();
  }

  const block = 64;
  const ceiling = 0.89;
  const blocks = Math.ceil(n / block);
  const need = new Float32Array(blocks + 1).fill(1);
  for (let b = 0; b < blocks; b++) {
    let peak = 0;
    const end = Math.min(n, (b + 1) * block);
    for (let i = b * block; i < end; i++) {
      const l = L[i] < 0 ? -L[i] : L[i];
      const r = R[i] < 0 ? -R[i] : R[i];
      if (l > peak) peak = l;
      if (r > peak) peak = r;
    }
    peak *= gain;
    need[b] = peak > ceiling ? ceiling / peak : 1;
  }
  const recover = 1 - exp(-block / (0.08 * SR));
  let g = Math.min(need[0], 1);
  for (let b = 0; b < blocks; b++) {
    const target = Math.min(need[b], need[b + 1]);
    const next = Math.min(target, g + (1 - g) * recover);
    const start = b * block;
    const end = Math.min(n, start + block);
    const step = (next - g) / block;
    for (let i = start; i < end; i++) {
      const k = gain * (g + step * (i - start));
      const l = L[i] * k;
      const r = R[i] * k;
      L[i] = l > 0.99 ? 0.99 : l < -0.99 ? -0.99 : l;
      R[i] = r > 0.99 ? 0.99 : r < -0.99 ? -0.99 : r;
    }
    g = next;
  }
}
