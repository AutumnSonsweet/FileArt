/**
 * FileArt's sample codec: block ADPCM with second-order linear prediction, in the family of the
 * SNES BRR and GameCube DSP formats. A frame of 16 samples is a header byte, which picks one of
 * 16 predictor pairs and a shift, then 16 signed residuals of 4 bits (9 bytes, 4.5 bits a
 * sample) or of 3 bits (7 bytes, 3.5 bits a sample), packed high bits first. Every zone carries
 * its own 16 predictor pairs, fitted to its sound when the bank is built.
 *
 * Decoding uses only 32-bit integer arithmetic, so every engine produces the same samples.
 */

export const FRAME = 16;
export const PAIRS = 16;
export type Bits = 3 | 4;

/** Bytes in one frame. */
export function frameBytes(bits: Bits): number {
  return 1 + 2 * bits;
}
/** Predictor coefficients are fixed point with this many fractional bits. */
const Q = 11;
const ROUND = 1 << (Q - 1);

function clamp16(x: number): number {
  return x < -32768 ? -32768 : x > 32767 ? 32767 : x;
}

/** Bytes needed for `frames` samples. */
export function encodedBytes(frames: number, bits: Bits = 4): number {
  return Math.ceil(frames / FRAME) * frameBytes(bits);
}

/** The 16 residuals of the frame at `f`, sign-extended. */
function unpack(data: Uint8Array, f: number, bits: Bits, r: Int32Array): void {
  if (bits === 4) {
    for (let k = 0; k < FRAME; k += 2) {
      const byte = data[f + 1 + (k >> 1)];
      r[k] = ((byte >> 4) ^ 8) - 8;
      r[k + 1] = ((byte & 15) ^ 8) - 8;
    }
    return;
  }
  // Two groups of eight 3-bit residuals, 24 bits each.
  for (let g = 0; g < 2; g++) {
    const o = f + 1 + 3 * g;
    const word = (data[o] << 16) | (data[o + 1] << 8) | data[o + 2];
    for (let k = 0; k < 8; k++) r[8 * g + k] = (((word >> (21 - 3 * k)) & 7) ^ 4) - 4;
  }
}

/** Decode `frames` samples into `out` starting at `at`. `coefs` holds 16 pairs [c1, c2] in Q11. */
export function decode(data: Uint8Array, frames: number, coefs: Int16Array, out: Int16Array, at = 0, bits: Bits = 4): void {
  const size = frameBytes(bits);
  const r = new Int32Array(FRAME);
  let h1 = 0;
  let h2 = 0;
  let o = at;
  const end = at + frames;
  for (let f = 0; o < end; f += size) {
    const head = data[f];
    const c1 = coefs[(head >> 4) * 2];
    const c2 = coefs[(head >> 4) * 2 + 1];
    const shift = head & 15;
    unpack(data, f, bits, r);
    for (let k = 0; k < FRAME && o < end; k++) {
      const s = clamp16(((c1 * h1 + c2 * h2 + ROUND) >> Q) + r[k] * (1 << shift));
      out[o++] = s;
      h2 = h1;
      h1 = s;
    }
  }
}

/* ---------------------------------------------------------------- encoder */

/**
 * Least-squares second-order predictors for every frame, clustered into 16 pairs by weighted
 * k-means. Always includes the plain pairs (0, 0) and (1, 0) so silence and DC code well.
 */
export function fitPredictors(pcm: Int16Array): Int16Array {
  const frames = Math.ceil(pcm.length / FRAME);
  const at = (i: number) => (i < 0 || i >= pcm.length ? 0 : pcm[i]);
  const cand: Array<[number, number, number]> = [];
  for (let f = 0; f < frames; f++) {
    let r11 = 0, r12 = 0, r22 = 0, r01 = 0, r02 = 0, e = 0;
    for (let k = 0; k < FRAME; k++) {
      const i = f * FRAME + k;
      const x0 = at(i), x1 = at(i - 1), x2 = at(i - 2);
      r11 += x1 * x1; r12 += x1 * x2; r22 += x2 * x2; r01 += x0 * x1; r02 += x0 * x2; e += x0 * x0;
    }
    if (e < 64) continue;
    const det = r11 * r22 - r12 * r12;
    let c1: number;
    let c2: number;
    if (Math.abs(det) > 1e-6 * (r11 * r22 + 1)) {
      c1 = (r01 * r22 - r02 * r12) / det;
      c2 = (r02 * r11 - r01 * r12) / det;
    } else {
      c1 = r11 > 0 ? r01 / r11 : 0;
      c2 = 0;
    }
    // Keep the filter stable and inside the fixed-point range.
    c1 = Math.max(-3.9, Math.min(3.9, c1));
    c2 = Math.max(-0.999, Math.min(0.999, c2));
    cand.push([c1, c2, Math.log(1 + e)]);
  }
  const fixed: Array<[number, number]> = [[0, 0], [1, 0]];
  const free = PAIRS - fixed.length;
  const centres: Array<[number, number]> = [];
  if (cand.length) {
    // Deterministic seeding: spread over the candidates sorted by c1.
    const sorted = cand.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (let k = 0; k < free; k++) {
      const c = sorted[Math.floor(((k + 0.5) * sorted.length) / free)];
      centres.push([c[0], c[1]]);
    }
    for (let iter = 0; iter < 12; iter++) {
      const sum = centres.map(() => [0, 0, 0]);
      for (const [c1, c2, w] of cand) {
        let best = 0;
        let bd = Infinity;
        for (let k = 0; k < centres.length; k++) {
          const d = (c1 - centres[k][0]) ** 2 + (c2 - centres[k][1]) ** 2;
          if (d < bd) { bd = d; best = k; }
        }
        sum[best][0] += c1 * w; sum[best][1] += c2 * w; sum[best][2] += w;
      }
      for (let k = 0; k < centres.length; k++) if (sum[k][2] > 0) centres[k] = [sum[k][0] / sum[k][2], sum[k][1] / sum[k][2]];
    }
  }
  while (centres.length < free) centres.push([2, -1]);
  const out = new Int16Array(PAIRS * 2);
  [...fixed, ...centres].forEach(([c1, c2], k) => {
    out[2 * k] = Math.max(-32768, Math.min(32767, Math.round(c1 * (1 << Q))));
    out[2 * k + 1] = Math.max(-32768, Math.min(32767, Math.round(c2 * (1 << Q))));
  });
  return out;
}

/**
 * Encode 16-bit PCM. For each frame every predictor pair is tried with the two most likely
 * shifts, and the choice with the least squared error after decoding is kept.
 */
export function encode(pcm: Int16Array, coefs: Int16Array, bits: Bits = 4): Uint8Array {
  const frames = Math.ceil(pcm.length / FRAME);
  const size = frameBytes(bits);
  const out = new Uint8Array(frames * size);
  const lo = -(1 << (bits - 1));
  const hi = (1 << (bits - 1)) - 1;
  const x = new Int32Array(FRAME);
  const best = new Int8Array(FRAME);
  const trial = new Int8Array(FRAME);
  let h1 = 0;
  let h2 = 0;
  for (let f = 0; f < frames; f++) {
    // The last frame may be short. Only its real samples count: coding toward padding would
    // spoil the samples just before a loop's seam.
    const valid = Math.min(FRAME, pcm.length - f * FRAME);
    for (let k = 0; k < FRAME; k++) x[k] = k < valid ? pcm[f * FRAME + k] : 0;
    trial.fill(0);
    let bestErr = Infinity;
    let bestHead = 0;
    let bh1 = 0;
    let bh2 = 0;
    for (let p = 0; p < PAIRS; p++) {
      const c1 = coefs[2 * p];
      const c2 = coefs[2 * p + 1];
      // The largest open-loop residual suggests the shift; try it and one either side.
      let peak = 0;
      let a1 = h1;
      let a2 = h2;
      for (let k = 0; k < valid; k++) {
        const r = x[k] - ((c1 * a1 + c2 * a2 + ROUND) >> Q);
        peak = Math.max(peak, Math.abs(r));
        a2 = a1;
        a1 = x[k];
      }
      let s0 = 0;
      while (s0 < 15 && peak > hi * (1 << s0)) s0++;
      for (let shift = Math.max(0, s0 - 1); shift <= Math.min(15, s0 + 1); shift++) {
        let e1 = h1;
        let e2 = h2;
        let err = 0;
        const step = 1 << shift;
        for (let k = 0; k < valid; k++) {
          const pred = (c1 * e1 + c2 * e2 + ROUND) >> Q;
          let n = Math.round((x[k] - pred) / step);
          n = n < lo ? lo : n > hi ? hi : n;
          // Rounding can overshoot at the clamp; step back if the other side codes closer.
          let s = clamp16(pred + n * step);
          if (n > lo) {
            const s2 = clamp16(pred + (n - 1) * step);
            if (Math.abs(x[k] - s2) < Math.abs(x[k] - s)) { n--; s = s2; }
          }
          if (n < hi) {
            const s3 = clamp16(pred + (n + 1) * step);
            if (Math.abs(x[k] - s3) < Math.abs(x[k] - s)) { n++; s = s3; }
          }
          trial[k] = n;
          err += (x[k] - s) * (x[k] - s);
          if (err >= bestErr) break;
          e2 = e1;
          e1 = s;
        }
        if (err < bestErr) {
          bestErr = err;
          bestHead = (p << 4) | shift;
          best.set(trial);
          bh1 = e1;
          bh2 = e2;
        }
      }
    }
    const o = f * size;
    out[o] = bestHead;
    if (bits === 4) {
      for (let k = 0; k < FRAME; k += 2) out[o + 1 + (k >> 1)] = ((best[k] & 15) << 4) | (best[k + 1] & 15);
    } else {
      for (let g = 0; g < 2; g++) {
        let word = 0;
        for (let k = 0; k < 8; k++) word |= (best[8 * g + k] & 7) << (21 - 3 * k);
        out[o + 1 + 3 * g] = word >> 16;
        out[o + 2 + 3 * g] = (word >> 8) & 255;
        out[o + 3 + 3 * g] = word & 255;
      }
    }
    h1 = bh1;
    h2 = bh2;
  }
  return out;
}
