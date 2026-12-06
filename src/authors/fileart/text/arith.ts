/**
 * Arithmetic coding, run backwards. A compressor's decoder turns any run of bits into choices,
 * each drawn from a table of odds, and its encoder turns those choices back into the same
 * bits. So the writer decodes a paragraph's bits into a sentence pattern and its words, and the
 * reader encodes what it parses. Likely choices use up fewer bits, and the tables make shorter
 * wording likelier, which is what keeps articles short.
 *
 * Everything here is whole-number arithmetic that stays below 2^53, where JavaScript numbers
 * are exact, so every engine builds the same tables and takes the same steps. No logarithms
 * and no powers: one table entry off by one would make an article unreadable elsewhere.
 */

/** A table's frequencies add up to this. */
export const TOTAL = 1048576;

const TOP = 4294967296;
const HALF = 2147483648;
const QUARTER = 1073741824;

/**
 * The interval both halves narrow, choice by choice: all 32-bit continuations of the bits
 * settled so far that the choices so far allow. Tables are cumulative: option i owns
 * cum[i] to cum[i + 1] of TOTAL.
 */
abstract class Coder {
  protected low = 0;
  protected high = TOP - 1;
  /** Bits after the settled ones known only as the opposite of the next bit to settle. */
  private pending = 0;
  /** How many bits of the stream the choices so far pin down. */
  settled = 0;

  protected reset(): void {
    this.low = 0;
    this.high = TOP - 1;
    this.pending = 0;
    this.settled = 0;
  }

  /** Narrow to option i's share. A product is under 2^52 and TOTAL is a power of two, so this is exact. */
  protected narrow(cum: Uint32Array, i: number): void {
    const range = this.high - this.low + 1;
    this.high = this.low + Math.floor((range * cum[i + 1]) / TOTAL) - 1;
    this.low += Math.floor((range * cum[i]) / TOTAL);
    this.narrowed();
    for (;;) {
      if (this.high < HALF) {
        this.settle(0);
        this.shift(0);
      } else if (this.low >= HALF) {
        this.settle(1);
        this.shift(HALF);
      } else if (this.low >= QUARTER && this.high < HALF + QUARTER) {
        // Straddling the middle: the next bit decides this one, as its opposite.
        this.pending++;
        this.shift(QUARTER);
      } else {
        break;
      }
    }
  }

  /** Called with the interval just narrowed, before any of its bits settle. */
  protected narrowed(): void {}

  private settle(bit: number): void {
    this.emit(bit);
    for (; this.pending > 0; this.pending--) this.emit(1 - bit);
  }

  protected emit(_bit: number): void {
    this.settled++;
  }

  /** Drop the interval's leading bit, having taken `base` off, and widen it to 32 bits again. */
  protected shift(base: number): void {
    this.low = (this.low - base) * 2;
    this.high = (this.high - base) * 2 + 1;
  }
}

/**
 * The writer's half: reads bits, makes choices.
 *
 * The bits run out before the last sentence does. What follows them is the writer's to make
 * up, so near the end more than one option can agree with the bits, and at the very end any
 * can. The writer is then asked which it would like, and can keep the ending short.
 */
export class Chooser extends Coder {
  /** The least and the greatest continuation the bits allow, in the interval's own 32-bit window. */
  private least = 0;
  private most = 0;
  private readonly bytes: Uint8Array;
  /** The next bit to read, and where the bits end. */
  private pos: number;
  private readonly stop: number;

  /** Reads the bits of bytes[start, end), most significant first. */
  constructor(bytes: Uint8Array, start: number, end: number) {
    super();
    this.bytes = bytes;
    this.pos = start * 8;
    this.stop = end * 8;
    for (let i = 0; i < 32; i++) this.read(0);
  }

  private read(base: number): void {
    const pos = this.pos;
    if (pos < this.stop) {
      const bit = (this.bytes[pos >> 3] >> (7 - (pos & 7))) & 1;
      this.pos = pos + 1;
      this.least = (this.least - base) * 2 + bit;
      this.most = (this.most - base) * 2 + bit;
    } else {
      // Past the end the least continuation is all zeros and the greatest all ones.
      this.least = (this.least - base) * 2;
      this.most = (this.most - base) * 2 + 1;
    }
  }

  /**
   * The option the coming bits pick from a table. When several would do, `among(from, to)`
   * says which of that run to take.
   */
  choose(cum: Uint32Array, among: (from: number, to: number) => number): number {
    const range = this.high - this.low + 1;
    const first = find(cum, range, this.least - this.low);
    let i = first;
    if (this.most !== this.least) {
      const last = find(cum, range, this.most - this.low);
      if (last > first) {
        // Options wholly inside what the bits allow settle every bit at once; the two at the ends may not.
        const from = Math.floor((range * cum[first]) / TOTAL) >= this.least - this.low ? first : first + 1;
        const to = Math.floor((range * cum[last + 1]) / TOTAL) - 1 <= this.most - this.low ? last : last - 1;
        if (from <= to) {
          i = among(from, to);
        } else {
          // Two options, each partly allowed: the one with more room.
          const edge = Math.floor((range * cum[last]) / TOTAL);
          i = edge - (this.least - this.low) >= this.most - this.low - edge + 1 ? first : last;
        }
      }
    }
    this.narrow(cum, i);
    return i;
  }

  protected override narrowed(): void {
    if (this.least < this.low) this.least = this.low;
    if (this.most > this.high) this.most = this.high;
  }

  protected override shift(base: number): void {
    super.shift(base);
    this.read(base);
  }
}

/** The last option whose share of `range` starts at or before `offset`. */
function find(cum: Uint32Array, range: number, offset: number): number {
  // Option i starts at floor(range * cum[i] / TOTAL), which is at or before `offset` just when
  // range * cum[i] is under `bound`. So find the most cum[i] can be, then look it up. The
  // division may round either way, and the two loops put that right; all the products are
  // whole numbers under 2^53.
  const bound = (offset + 1) * TOTAL;
  let most = Math.floor(bound / range);
  while (range * most >= bound) most--;
  while (range * (most + 1) < bound) most++;
  let lo = 0;
  let hi = cum.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= most) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** The reader's half: takes the choices, gives back the bits. */
export class Recorder extends Coder {
  /** The settled bits, most significant first; those past the end are counted, not kept. */
  readonly bytes: Uint8Array;

  constructor(capacity: number) {
    super();
    this.bytes = new Uint8Array(capacity);
  }

  /** Start a new stream. */
  begin(): void {
    this.reset();
    this.bytes.fill(0);
  }

  record(cum: Uint32Array, i: number): void {
    this.narrow(cum, i);
  }

  protected override emit(bit: number): void {
    const at = this.settled++;
    if (bit && at >> 3 < this.bytes.length) this.bytes[at >> 3] |= 0x80 >> (at & 7);
  }
}

/**
 * A table with some of its options left out. Those still in share TOTAL in the proportions
 * they had, so writer and reader, who leave out the same options, work from the same odds.
 */
export class Subset {
  /** Each option's share of the whole table. */
  private readonly freq: Uint32Array;
  private readonly whole: number;
  private readonly out: Uint8Array;
  private readonly buffer: Uint32Array;
  /** Views of the buffer, by how many options they hold. */
  private readonly views: Uint32Array[] = [];
  /** Where each option stands among those still in, or -1. */
  private readonly places: Int32Array;
  /** The options still in, in order. */
  readonly ids: Int32Array;
  /** How many are still in. */
  size: number;
  /** The shares of those still in, added up. */
  private rest: number;
  private cum: Uint32Array;
  private stale = true;

  constructor(whole: Uint32Array) {
    const n = whole.length - 1;
    this.freq = new Uint32Array(n);
    for (let i = 0; i < n; i++) this.freq[i] = whole[i + 1] - whole[i];
    this.whole = whole[n];
    this.out = new Uint8Array(n);
    this.buffer = new Uint32Array(n + 1);
    this.places = new Int32Array(n);
    this.ids = new Int32Array(n);
    this.size = n;
    this.rest = this.whole;
    this.cum = whole;
  }

  /** Put every option back in. */
  reset(): void {
    if (this.size === this.freq.length) return;
    this.out.fill(0);
    this.size = this.freq.length;
    this.rest = this.whole;
    this.stale = true;
  }

  /** Leave an option out from now on. */
  drop(i: number): void {
    if (this.out[i]) return;
    this.out[i] = 1;
    this.size--;
    this.rest -= this.freq[i];
    this.stale = true;
  }

  /** Cumulative frequencies of the options still in; entry j is option `ids[j]`. */
  table(): Uint32Array {
    if (this.stale) this.build();
    return this.cum;
  }

  /** Where option i stands in `table()`, or -1 when it is left out. */
  place(i: number): number {
    if (this.stale) this.build();
    return this.places[i];
  }

  private build(): void {
    const { freq, out, buffer, places, ids, rest } = this;
    let m = 0;
    let sum = 0;
    for (let i = 0; i < freq.length; i++) {
      if (out[i]) {
        places[i] = -1;
        continue;
      }
      places[i] = m;
      ids[m++] = i;
      sum += freq[i];
      // The running sum times TOTAL / rest, rounded down. The product is under 2^40 and exact;
      // a quotient that is not whole falls short of the next whole number by 1 / rest or more,
      // far more than the division's rounding, so the floor is exact too.
      buffer[m] = Math.floor((sum * TOTAL) / rest);
    }
    this.cum = this.views[m] ??= buffer.subarray(0, m + 1);
    this.stale = false;
  }
}

/* ------------------------------------------------------------------ tables */

/**
 * A weight m * 2^e with 2^25 <= m < 2^26, or zero: floating point in whole-number steps.
 * Weights of whole sentences span hundreds of binary orders, too many for fixed point.
 */
type Num = readonly [m: number, e: number];

const M = 33554432;
const ZERO: Num = [0, 0];
const ONE: Num = [M, -25];
/** Powers of two by doubling, which is exact. */
const POW2 = (() => {
  const t = [1];
  for (let i = 1; i <= 27; i++) t.push(t[i - 1] * 2);
  return t;
})();

function times(a: Num, b: Num): Num {
  if (!a[0] || !b[0]) return ZERO;
  const p = a[0] * b[0];
  return p >= 2 * M * M ? [Math.floor(p / (2 * M)), a[1] + b[1] + 26] : [Math.floor(p / M), a[1] + b[1] + 25];
}

function plus(a: Num, b: Num): Num {
  if (!a[0]) return b;
  if (!b[0]) return a;
  if (a[1] < b[1]) [a, b] = [b, a];
  const d = a[1] - b[1];
  if (d > 26) return a;
  const m = a[0] + Math.floor(b[0] / POW2[d]);
  return m >= 2 * M ? [Math.floor(m / 2), a[1] + 1] : [m, a[1]];
}

/** t / 2^26, for a whole t from 1 to 2^26. */
function fraction(t: number): Num {
  let e = -26;
  while (t < M) {
    t *= 2;
    e--;
  }
  return t >= 2 * M ? ONE : [t, e];
}

/** a times a whole number under 2^20. */
function scaled(a: Num, n: number): Num {
  let m = a[0] * n;
  let e = a[1];
  while (m >= 2 * M) {
    m = Math.floor(m / 2);
    e++;
  }
  return m ? [m, e] : ZERO;
}

const less = (a: Num, b: Num) => (a[0] && b[0] ? (a[1] !== b[1] ? a[1] < b[1] : a[0] < b[0]) : !a[0] && b[0] > 0);

/** q^0 to q^max. */
function powers(q: Num, max: number): Num[] {
  const t: Num[] = [ONE];
  for (let i = 1; i <= max; i++) t.push(times(t[i - 1], q));
  return t;
}

/** What a grammar's choices cost in characters. */
export interface Shape {
  /** Each word list as the lengths of its options. */
  lists: readonly (readonly number[])[];
  /** Each sentence pattern: the length of its fixed text, and the list each of its slots draws from. */
  patterns: readonly { fixed: number; slots: readonly number[] }[];
}

export interface Tables {
  /** Cumulative frequencies of each list's options. */
  lists: Uint32Array[];
  /** Cumulative frequencies of the sentence patterns. */
  patterns: Uint32Array;
}

interface Weights {
  /** q^length for every length in use. */
  pw: Num[];
  /** Each list's options together. */
  lists: Num[];
  /** Each pattern with all the ways to fill it. */
  patterns: Num[];
}

/** Weigh every sentence the grammar can write at q^(its length). */
function weigh(shape: Shape, q: Num): Weights {
  let longest = 0;
  for (const p of shape.patterns) longest = Math.max(longest, p.fixed);
  for (const list of shape.lists) for (const n of list) longest = Math.max(longest, n);
  const pw = powers(q, longest);
  const lists = shape.lists.map((list) => {
    const counts = new Map<number, number>();
    for (const n of list) counts.set(n, (counts.get(n) ?? 0) + 1);
    let sum = ZERO;
    for (const n of [...counts.keys()].sort((a, b) => b - a)) sum = plus(sum, scaled(pw[n], counts.get(n)!));
    return sum;
  });
  const patterns = shape.patterns.map((p) => p.slots.reduce((w, s) => times(w, lists[s]), pw[p.fixed]));
  return { pw, lists, patterns };
}

/**
 * The q, in 2^-26ths, at which the weights of all sentences add up to one. Choosing each
 * sentence with probability q^length is then a proper distribution, and no other packs more
 * bits into a character: log2(1/q) bits each.
 */
function tightest(shape: Shape): number {
  let lo = 0;
  let hi = 2 * M;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    const sum = weigh(shape, fraction(mid)).patterns.reduce(plus, ZERO);
    if (less(sum, ONE)) lo = mid;
    else hi = mid;
  }
  return hi;
}

/** Leans are whole numbers of these steps. */
const STEPS = 64;

/** a^(steps / STEPS), rounded down a little: the largest r with r^STEPS no more than a, multiplied out. */
function tempered(a: Num, steps: number): Num {
  if (!a[0] || !steps) return ONE;
  // a = 2^(STEPS * k) * b with b from 2^25 up to 2^90, so b's root is between 1 and 4.
  const k = Math.floor(a[1] / STEPS);
  const b: Num = [a[0], a[1] - STEPS * k];
  // The root as t / 2^25.
  const at = (t: number): Num => (t < 2 * M ? [t, -25] : [Math.floor(t / 2), -24]);
  let lo = M;
  let hi = 4 * M;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    let p = at(mid);
    for (let s = 1; s < STEPS; s *= 2) p = times(p, p);
    if (less(b, p)) hi = mid;
    else lo = mid;
  }
  const r = at(lo);
  let out: Num = ONE;
  for (let i = 0; i < steps; i++) out = times(out, r);
  return [out[0], out[1] + k * steps];
}

/**
 * Share TOTAL among the weights in proportion, as a cumulative table. Every option gets at
 * least 1, and none more than `most` times an even share, so nothing crowds out the rest.
 */
function spread(weights: readonly Num[], most: number): Uint32Array {
  const n = weights.length;
  if (n < 1 || n > TOTAL / 64) throw new Error(`A choice among ${n} options`);
  const limit = most >= n ? TOTAL : Math.max(Math.ceil(TOTAL / n), Math.floor((TOTAL * most) / n));
  const freq = new Array<number>(n).fill(0);
  let open = weights.map((_, i) => i);
  let budget = TOTAL;
  while (open.length) {
    let top = -Infinity;
    for (const i of open) if (weights[i][0] && weights[i][1] > top) top = weights[i][1];
    // On one scale, where the heaviest is 2^25 or more; far lighter ones round to nothing.
    const ints = open.map((i) => {
      const w = weights[i];
      return w[0] && top - w[1] <= 26 ? Math.floor(w[0] / POW2[top - w[1]]) : 0;
    });
    let sum = 0;
    for (const v of ints) sum += v;
    const spare = budget - open.length;
    const share: number[] = [];
    const rest: number[] = [];
    let given = 0;
    for (const v of ints) {
      // Under 2^46, so the remainder and the quotient are exact.
      const p = sum ? v * spare : 0;
      const r = sum ? p % sum : 0;
      const f = sum ? (p - r) / sum : 0;
      share.push(1 + f);
      rest.push(r);
      given += f;
    }
    // What rounding down left over goes to the largest remainders, earlier options first.
    const order = share.map((_, j) => j).sort((x, y) => rest[y] - rest[x] || x - y);
    for (let j = 0; j < spare - given; j++) share[order[j % order.length]]++;
    if (!share.some((f) => f > limit)) {
      open.forEach((i, j) => (freq[i] = share[j]));
      break;
    }
    // Those over the limit get the limit; the rest share what that leaves, by the same rule.
    open = open.filter((i, j) => {
      if (share[j] <= limit) return true;
      freq[i] = limit;
      budget -= limit;
      return false;
    });
  }
  const cum = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + freq[i];
  if (cum[n] !== TOTAL) throw new Error('A table that does not add up');
  return cum;
}

/**
 * Frequency tables for a grammar.
 *
 * `lean` says how strongly shorter wording is preferred. At 1 every sentence the grammar can
 * write is as likely as its length allows at best: q^length, for the q at which those add up
 * to one. That gives the shortest articles, written mostly in the few densest patterns and the
 * shortest words. At 0 every option of a choice is as likely as any other. In between, each
 * option's weight at 1 is raised to the power `lean`, which trades the least length for the
 * most variety.
 *
 * `mostPattern` and `mostWord` are ceilings on any one option of a choice: at most that many
 * times an even share.
 */
export function tables(shape: Shape, lean: number, mostPattern: number, mostWord: number): Tables {
  const steps = Math.min(STEPS, Math.max(0, Math.round(lean * STEPS)));
  if (!steps) return { lists: shape.lists.map((list) => spread(list.map(() => ONE), 1)), patterns: spread(shape.patterns.map(() => ONE), 1) };
  const tight = weigh(shape, fraction(tightest(shape)));
  const pw = powers(tempered(tight.pw[1], steps), tight.pw.length - 1);
  return {
    lists: shape.lists.map((list) => spread(list.map((n) => pw[n]), mostWord)),
    patterns: spread(tight.patterns.map((w) => tempered(w, steps)), mostPattern),
  };
}
