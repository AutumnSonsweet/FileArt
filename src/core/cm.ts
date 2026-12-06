/**
 * A small context-mixing compressor. For each bit, six models each guess the odds of a one:
 * the last 0, 1, 2 and 3 bytes, the word so far, and the longest earlier stretch that ended as
 * the last few bytes do, which says what came next that time. A mixer, trained as it goes,
 * blends the guesses, and a binary arithmetic coder spends close to the information the blend
 * leaves. Text and code shrink to a third or less, and what repeats costs next to nothing.
 * Everything is integer arithmetic, so every engine writes the same bytes. The method is the
 * one Matt Mahoney's PAQ compressors made well known.
 */

/** Contexts kept in counters: orders 0 to 3, then the word. */
const N = 5;
/** Inputs to the mixer: those and the match. */
const INPUTS = N + 1;
/** Counts stop at this, so old statistics keep fading. */
const LIMIT = 30;
/** A match is followed once the last four bytes have been seen before. */
const MIN_MATCH = 4;
/** How far back a match's length is counted. */
const MAX_MATCH = 400;

/** 4096 / (1 + e^-x) at x = -8, -7.5, ... 8, rounded: the logistic curve on a 12-bit scale. */
const SQUASH = [
  1, 2, 4, 6, 10, 17, 27, 45, 74, 120, 194, 311, 488, 747, 1102, 1546, 2048, 2550, 2994, 3349, 3608, 3785, 3902, 3976, 4022, 4051,
  4069, 4079, 4086, 4090, 4092, 4094, 4095,
];

/** The logistic curve by interpolating SQUASH; d in -2047..2047 stands for x = d / 256. */
function squash(d: number): number {
  if (d > 2047) return 4095;
  if (d < -2047) return 1;
  const w = d & 127;
  const i = (d >> 7) + 16;
  return (SQUASH[i] * (128 - w) + SQUASH[i + 1] * w + 64) >> 7;
}

/** Inverse of squash, as a table over 0..4095. */
const STRETCH = (() => {
  const t = new Int16Array(4096);
  let at = 0;
  for (let x = -2047; x <= 2047; x++) {
    const v = squash(x);
    for (let j = at; j <= v; j++) t[j] = x;
    at = v + 1;
  }
  for (let j = at; j < 4096; j++) t[j] = 2047;
  return t;
})();

/** 1024 / (n + 1.5): how far a counter that has seen n bits moves toward the next one. */
const STEP = Int32Array.from({ length: LIMIT + 1 }, (_, n) => Math.floor(1024 / (n + 1.5)));

/** Match lengths in 24 classes, finer where short: how far to trust a match is learned for each. */
const CLASSES = 24;
const LENGTH_CLASS = Uint8Array.from({ length: MAX_MATCH + 2 }, (_, len) =>
  len < 16 ? len : len < 32 ? 16 + ((len - 16) >> 2) : len < 64 ? 20 + ((len - 32) >> 4) : len < 256 ? 22 : 23,
);

/** The predictor: identical state on both sides, fed the same bits. */
class Model {
  /** The bytes so far: the first `pos` of `buf`. */
  private readonly buf: Uint8Array;
  private readonly store: boolean;
  private pos = 0;
  private readonly bits: number;
  /** Each counter's probability of a one, 16-bit, and how many bits it has seen. */
  private readonly prob: Uint16Array;
  private readonly count: Uint8Array;
  /** The mixer's weights: a set for each state of the match and each run of bits so far in the byte. */
  private readonly weights = new Int32Array(3 * 256 * INPUTS).fill(Math.floor(65536 / 4));
  private set = INPUTS;
  /** The mixer learns fast at first and more slowly as it goes; in sixteenths. */
  private rate = 96;
  private readonly hashes = new Int32Array(N);
  private readonly slots = new Int32Array(N);
  private readonly st = new Int32Array(INPUTS);
  private word = 0;
  /** The bits of the current byte so far, after a leading 1, and how many there are. */
  private c0 = 1;
  private bit = 0;
  private p = 2048;
  /** Where the last four bytes, hashed, were last seen. */
  private readonly last: Int32Array;
  private readonly lastShift: number;
  /** The match: the place in `buf` of the byte it says comes next, and how many bytes back it holds. */
  private ptr = 0;
  private len = 0;
  /** Whether the match agrees with the current byte so far, and the bit it expects next. */
  private live = false;
  private expect = 0;
  /** For each class of length, how often such a match has been right, and over how many bits. */
  private readonly right = new Uint16Array(CLASSES).fill(49152);
  private readonly tries = new Uint8Array(CLASSES);
  private cls = 0;

  /**
   * `buf` is where the bytes are, or will be put when `store` is set; tables grow with its
   * length, up to 2^18 counters a context.
   */
  constructor(buf: Uint8Array, store: boolean) {
    this.buf = buf;
    this.store = store;
    const size = buf.length;
    let bits = 12;
    while (bits < 18 && 1 << bits < size * 8) bits++;
    this.bits = bits;
    this.prob = new Uint16Array(N << bits).fill(32768);
    this.count = new Uint8Array(N << bits);
    let lb = 10;
    while (lb < 18 && 1 << lb < size) lb++;
    this.last = new Int32Array(1 << lb);
    this.lastShift = 32 - lb;
    this.rehash();
    this.locate();
  }

  /** Probability that the next bit is 1, on a 12-bit scale. */
  predict(): number {
    const { weights, st, prob, slots } = this;
    const w = this.set;
    let dot = 0;
    for (let i = 0; i < N; i++) {
      const s = STRETCH[prob[slots[i]] >> 4];
      st[i] = s;
      dot += weights[w + i] * s;
    }
    let s = 0;
    if (this.live) {
      const t = STRETCH[this.right[this.cls] >> 4];
      s = this.expect ? t : -t;
    }
    st[N] = s;
    dot += weights[w + N] * s;
    this.p = squash(Math.floor(dot / 65536));
    return this.p;
  }

  update(bit: number): void {
    const { weights, st, prob, count, slots } = this;
    const err = (((bit << 12) - this.p) * this.rate) >> 4;
    const w = this.set;
    const target = bit ? 65535 : 0;
    for (let i = 0; i < N; i++) {
      const v = weights[w + i] + ((st[i] * err) >> 10);
      weights[w + i] = v > 0x3fffff ? 0x3fffff : v < -0x3fffff ? -0x3fffff : v;
      const slot = slots[i];
      const n = count[slot];
      const p = prob[slot];
      prob[slot] = p + (((target - p) * STEP[n]) >> 10);
      if (n < LIMIT) count[slot] = n + 1;
    }
    const v = weights[w + N] + ((st[N] * err) >> 10);
    weights[w + N] = v > 0x3fffff ? 0x3fffff : v < -0x3fffff ? -0x3fffff : v;
    if (this.live) {
      const c = this.cls;
      const n = this.tries[c];
      const p = this.right[c];
      const hit = bit === this.expect;
      this.right[c] = p + ((((hit ? 65535 : 0) - p) * STEP[n]) >> 10);
      if (n < LIMIT) this.tries[c] = n + 1;
      if (!hit) this.len = 0;
    }
    this.c0 = (this.c0 << 1) | bit;
    this.bit++;
    if (this.bit === 8) {
      if (this.store) this.buf[this.pos] = this.c0 & 255;
      this.pos++;
      this.c0 = 1;
      this.bit = 0;
      this.rate = 16 + Math.floor(40960 / (512 + this.pos));
      this.rehash();
      this.rematch();
    }
    this.locate();
  }

  /** Hash each context, once a byte. */
  private rehash(): void {
    const { buf, pos, hashes } = this;
    for (let i = 0; i < N - 1; i++) {
      let h = Math.imul(i + 1, 0x2545f491);
      for (let k = 0; k < i; k++) h = Math.imul(h ^ (pos - 1 - k >= 0 ? buf[pos - 1 - k] : 0), 0x01000193) + k;
      hashes[i] = h;
    }
    // The word: letters without their case, digits, and everything past ASCII, since the last byte that was none of those.
    const c = pos > 0 ? buf[pos - 1] : 0;
    const upper = c >= 65 && c <= 90;
    const letter = upper || c >= 128 || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 95;
    this.word = letter ? Math.imul(this.word + (upper ? c + 32 : c) + 1, 0x2f0b3a55) : 0;
    hashes[N - 1] = Math.imul(this.word ^ 0x5bd1e995, 0x01000193) + (letter ? 0 : c);
  }

  /** Once a byte: follow the match a byte on, or look for one where the last four bytes were last seen. */
  private rematch(): void {
    const { buf, pos } = this;
    if (this.len > 0) {
      if (this.len < MAX_MATCH) this.len++;
      this.ptr++;
    }
    if (pos < MIN_MATCH) return;
    let h = 0;
    for (let k = 1; k <= MIN_MATCH; k++) h = Math.imul(h ^ buf[pos - k], 0x2c9277b5) + k;
    h = Math.imul(h, 0x9e3779b1) >>> this.lastShift;
    if (this.len === 0) {
      const there = this.last[h];
      if (there > 0) {
        let len = 0;
        while (len < MAX_MATCH && len < there && buf[there - 1 - len] === buf[pos - 1 - len]) len++;
        if (len >= MIN_MATCH) {
          this.len = len;
          this.ptr = there;
        }
      }
    }
    this.last[h] = pos;
  }

  /** For the bit to come: each context's counter, what the match expects, and the mixer's weights. */
  private locate(): void {
    const { hashes, slots, c0 } = this;
    const shift = 32 - this.bits;
    for (let i = 0; i < N; i++) slots[i] = (i << this.bits) | (Math.imul(hashes[i] + c0, 0x9e3779b1) >>> shift);
    let state = 0;
    this.live = false;
    if (this.len > 0) {
      // The match holds inside this byte while the bits so far are the top bits of the byte it expects.
      const b = this.buf[this.ptr] | 256;
      if (b >> (8 - this.bit) === c0) {
        this.live = true;
        this.expect = (b >> (7 - this.bit)) & 1;
        this.cls = LENGTH_CLASS[this.len];
        state = this.len < 16 ? 1 : 2;
      } else {
        this.len = 0;
      }
    }
    this.set = (state * 256 + c0) * INPUTS;
  }
}

/** Compress `bytes`; the output does not record the length, so keep it alongside. */
export function compress(bytes: Uint8Array): Uint8Array {
  const model = new Model(bytes, false);
  let out = new Uint8Array(Math.max(16, bytes.length >> 1));
  let len = 0;
  let x1 = 0;
  let x2 = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    const c = bytes[i];
    for (let j = 7; j >= 0; j--) {
      const bit = (c >> j) & 1;
      const xmid = x1 + ((x2 - x1) >>> 12) * model.predict();
      if (bit) x2 = xmid;
      else x1 = xmid + 1;
      model.update(bit);
      while (((x1 ^ x2) & 0xff000000) === 0) {
        if (len === out.length) {
          const grown = new Uint8Array(out.length * 2);
          grown.set(out);
          out = grown;
        }
        out[len++] = x2 >>> 24;
        x1 = (x1 << 8) >>> 0;
        x2 = ((x2 << 8) | 255) >>> 0;
      }
    }
  }
  // One more byte pins the final interval: x1 and x2 differ in their top bytes, so x2's top byte
  // followed by zeros, which is how the decoder reads past the end, lies between them.
  const tail = new Uint8Array(len + 1);
  tail.set(out.subarray(0, len));
  tail[len] = x2 >>> 24;
  return tail;
}

/** Decompress `n` bytes from `code`; bytes past its end read as zero. */
export function decompress(code: Uint8Array, n: number): Uint8Array {
  const out = new Uint8Array(n);
  // The model puts each byte into `out` as its last bit comes in.
  const model = new Model(out, true);
  let at = 0;
  let x1 = 0;
  let x2 = 0xffffffff;
  let x = 0;
  for (let i = 0; i < 4; i++) x = ((x << 8) | (code[at++] ?? 0)) >>> 0;
  for (let i = 0; i < 8 * n; i++) {
    const xmid = x1 + ((x2 - x1) >>> 12) * model.predict();
    const bit = x <= xmid ? 1 : 0;
    if (bit) x2 = xmid;
    else x1 = xmid + 1;
    model.update(bit);
    while (((x1 ^ x2) & 0xff000000) === 0) {
      x1 = (x1 << 8) >>> 0;
      x2 = ((x2 << 8) | 255) >>> 0;
      x = ((x << 8) | (code[at++] ?? 0)) >>> 0;
    }
  }
  return out;
}
