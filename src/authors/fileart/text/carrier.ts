/**
 * What an article spells out: the file's length, then the file in sections of 16 KB. A section
 * is stored as it is, or compressed when that is shorter, and laid out in paragraphs of its
 * own, so an edit inside one section leaves every other section's paragraphs alone; in a
 * section stored as it is, an edit rewrites one paragraph. Each byte is XORed with a key from
 * its place in its section, so runs of zeros or plain text still read as varied prose.
 *
 * The section is a trade. The compressor learns a file as it reads, so longer sections come out
 * smaller: at 16 KB, text and code take about a tenth less than at 4 KB. But an edit to a
 * section that compresses rewrites all of that section's paragraphs.
 *
 * Nothing is padded. A section's first paragraph carries the section's head and whatever does
 * not fill whole paragraphs after it; the reader learns its size from the head as it goes.
 */

import { compress, decompress } from '../../../core/cm.ts';
import { dlog2 } from '../../../core/dmath.ts';
import { fmix32, mix } from '../../../core/rng.ts';

/** File bytes per section. */
export const SECTION = 16384;

/**
 * The longest file an article is read back as. The length an article declares is believed
 * before its sections are read, so a damaged or made-up one must not ask for more than this.
 */
export const LONGEST = 1 << 26;

/**
 * A section opens with one byte saying it is stored as it is, or with the size of its
 * compressed form, which is at least 1 and at least 2 under the section's own size. A section of
 * up to SHORT bytes has a compressed size under 255, which takes one byte; a longer one takes
 * two, the first of them below 64 since the size is under SECTION.
 */
const RAW = 0x80;
const SHORT = 256;
const RAW_SHORT = 0xff;

/** Bits a byte above which bytes look like noise. */
const NOISY = 7.6;
/** The shortest stretch whose bits a byte say anything: fewer random bytes than this fall under NOISY by chance. */
const STRETCH = 1024;

const key = (j: number, salt: number) => fmix32(mix(j, salt, 0x5eed)) & 0xff;

/** Salt for section k's bytes; the length's own bytes use the article's head salt. */
const sectionSalt = (k: number, length: number) => mix(k, length + 1, 0x5ec7);

export interface Carrier {
  bytes: Uint8Array;
  /** Where each paragraph starts in `bytes`, then where the last one ends. */
  cuts: number[];
  /** Where each section starts in `bytes`; section 0 includes the length. */
  starts: number[];
}

/** Whether `n` values counted in `counts` are spread as evenly as noise. */
function even(counts: Uint32Array, n: number): boolean {
  let sum = 0;
  for (const c of counts) if (c) sum += c * dlog2(c);
  return n * dlog2(n) - sum > NOISY * n;
}

/**
 * Whether a section is noise all through, which is not worth the time to try to compress.
 * Noise looks even however it is counted; a section is tried when any of these does not:
 * its bytes, the bytes of any eighth of it (part of it may be text), the steps between bytes
 * one to four apart (samples and pixels move a little at a time), or when a good share of it
 * says again what it said before.
 */
function noisy(part: Uint8Array): boolean {
  const n = part.length;
  const counts = new Uint32Array(256);
  for (const b of part) counts[b]++;
  if (!even(counts, n)) return false;
  if (n < 2 * STRETCH) return true;
  const size = Math.max(STRETCH, n >> 3);
  for (let at = 0; at + size <= n; at += size) {
    counts.fill(0);
    for (let i = at; i < at + size; i++) counts[part[i]]++;
    if (!even(counts, size)) return false;
  }
  for (let d = 1; d <= 4; d++) {
    counts.fill(0);
    for (let i = d; i < n; i++) counts[(part[i] - part[i - d]) & 255]++;
    if (!even(counts, n - d)) return false;
  }
  // Four bytes that stood somewhere before: in noise of this length, next to never.
  const seen = new Int32Array(4096);
  let again = 0;
  for (let i = 3; i < n; i++) {
    const four = part[i] | (part[i - 1] << 8) | (part[i - 2] << 16) | (part[i - 3] << 24);
    const slot = Math.imul(four, 0x9e3779b1) >>> 20;
    const j = seen[slot];
    if (j && part[j] === part[i] && part[j - 1] === part[i - 1] && part[j - 2] === part[i - 2] && part[j - 3] === part[i - 3]) again++;
    seen[slot] = i;
  }
  return again * 16 < n;
}

/** The length, seven bits a byte from the lowest; all bytes but the last have the top bit set. */
function lengthBytes(n: number): number[] {
  const out: number[] = [];
  for (;;) {
    const low = n % 128;
    n = (n - low) / 128;
    if (!n) return [...out, low];
    out.push(low | 128);
  }
}

/**
 * Bytes carried by a section's first paragraph: `head` bytes that say what follows, then as
 * many of the `rest` as do not fill whole paragraphs, and one paragraph more when that would
 * leave it under half a paragraph. Every later paragraph carries `block` bytes.
 */
function opening(head: number, rest: number, block: number): number {
  let extra = rest % block;
  if (rest >= block && 2 * (head + extra) < block) extra += block;
  return head + extra;
}

/** Lay out `file` for an article whose paragraphs carry `block` bytes each. */
export function build(file: Uint8Array, block: number, headSalt: number): Carrier {
  const pieces: Uint8Array[] = [];
  const cuts = [0];
  const starts: number[] = [];
  let total = 0;
  const length = lengthBytes(file.length);
  const count = Math.ceil(file.length / SECTION);
  for (let k = 0; k < Math.max(1, count); k++) {
    const part = file.subarray(k * SECTION, Math.min(file.length, (k + 1) * SECTION));
    const tried = part.length && !noisy(part) ? compress(part) : null;
    const packed = tried && tried.length + 1 < part.length ? tried : null;
    const lead = k === 0 ? length.length : 0;
    const head = lead + (count ? (packed && part.length > SHORT ? 2 : 1) : 0);
    const body = packed ?? part;
    const piece = new Uint8Array(head + body.length);
    if (k === 0) piece.set(length);
    if (part.length > SHORT) {
      if (packed) {
        piece[lead] = packed.length >> 8;
        piece[lead + 1] = packed.length & 255;
      } else {
        piece[lead] = RAW;
      }
    } else if (count) {
      piece[lead] = packed ? packed.length : RAW_SHORT;
    }
    piece.set(body, head);
    const salt = sectionSalt(k, file.length);
    for (let j = 0; j < piece.length; j++) piece[j] ^= key(j, j < lead ? headSalt : salt);
    starts.push(total);
    for (let at = opening(head, body.length, block); at <= piece.length; at += block) cuts.push(total + at);
    pieces.push(piece);
    total += piece.length;
  }
  const bytes = new Uint8Array(total);
  pieces.forEach((p, k) => bytes.set(p, starts[k]));
  return { bytes, cuts, starts };
}

/** How many bytes a paragraph carries, and whether that is settled or only as far as can be told yet. */
export type Size = readonly [bytes: number, sure: boolean];

/** Reads a carrier back, a paragraph at a time. */
export class Unbuilder {
  private readonly block: number;
  private readonly headSalt: number;
  /** The most sections the article has room for: each takes a paragraph. */
  private readonly room: number;
  private length = -1;
  private file = new Uint8Array(0);
  /** The section being read, and how much of it has come in. */
  private k = 0;
  private section = new Uint8Array(0);
  private at = 0;
  private head = 0;
  /** Whether it is compressed. */
  private packed = false;
  private done = false;
  private readonly whole: Size;

  constructor(block: number, headSalt: number, paragraphs: number) {
    this.block = block;
    this.headSalt = headSalt;
    this.room = paragraphs;
    this.whole = [block, true];
  }

  private get count(): number {
    return Math.ceil(this.length / SECTION);
  }

  /**
   * The size of the next paragraph, given the first `have` bytes of it. Until those show the
   * section's whole head, the answer is how many bytes will show more, never more than the
   * paragraph holds. Null when no paragraph can follow or the head makes no sense.
   */
  size(paragraph: Uint8Array, have: number): Size | null {
    if (this.done) return null;
    if (this.at > 0) return this.whole;
    let j = 0;
    if (this.k === 0) {
      let n = 0;
      let scale = 1;
      for (;;) {
        if (j === have) return [j + 1, false];
        const b = paragraph[j] ^ key(j, this.headSalt);
        j++;
        n += (b & 127) * scale;
        scale *= 128;
        if (b < 128) {
          // One spelling per length: no empty high digits.
          if (b === 0 && j > 1) return null;
          break;
        }
        if (j === 5) return null;
      }
      if (n > LONGEST || Math.ceil(n / SECTION) > this.room) return null;
      this.length = n;
      if (!n) {
        // An empty file: the length is all there is.
        this.head = j;
        this.section = new Uint8Array(j);
        return [j, true];
      }
    }
    const salt = sectionSalt(this.k, this.length);
    if (j === have) return [j + 1, false];
    const mode = paragraph[j] ^ key(j, salt);
    j++;
    const size = Math.min(SECTION, this.length - this.k * SECTION);
    let rest = size;
    this.packed = mode !== (size > SHORT ? RAW : RAW_SHORT);
    if (this.packed) {
      rest = mode;
      if (size > SHORT) {
        if (j === have) return [j + 1, false];
        rest = (mode << 8) | (paragraph[j] ^ key(j, salt));
        j++;
      }
      // Only sizes the writer would have chosen: compressed is at least two bytes shorter.
      if (rest < 1 || rest + 1 >= size) return null;
    }
    this.head = j;
    this.section = new Uint8Array(j + rest);
    return [opening(j, rest, this.block), true];
  }

  /** Take in a paragraph's bytes, as many as `size` said for sure. */
  take(paragraph: Uint8Array): boolean {
    if (this.done || this.at + paragraph.length > this.section.length) return false;
    if (this.k === 0 && this.at === 0) this.file = new Uint8Array(this.length);
    this.section.set(paragraph, this.at);
    this.at += paragraph.length;
    if (this.at < this.section.length) return true;
    if (this.length) {
      const s = this.section;
      const salt = sectionSalt(this.k, this.length);
      for (let j = this.head; j < s.length; j++) s[j] ^= key(j, salt);
      const size = Math.min(SECTION, this.length - this.k * SECTION);
      const body = s.subarray(this.head);
      this.file.set(this.packed ? decompress(body, size) : body, this.k * SECTION);
    }
    this.k++;
    this.at = 0;
    this.done = this.k >= this.count;
    return true;
  }

  /** The file, once every section has come in. */
  result(): Uint8Array | null {
    return this.done ? this.file : null;
  }
}

/** The file laid out in `carrier`, or null when it is not a well-formed carrier. */
export function unbuild(carrier: Uint8Array, block: number, headSalt: number): Uint8Array | null {
  const reader = new Unbuilder(block, headSalt, carrier.length);
  let at = 0;
  while (at < carrier.length) {
    const rest = carrier.subarray(at);
    let size = reader.size(rest, 0);
    while (size && !size[1] && size[0] <= rest.length) size = reader.size(rest, size[0]);
    if (!size || size[0] > rest.length || !reader.take(rest.subarray(0, size[0]))) return null;
    at += size[0];
  }
  return reader.result();
}
