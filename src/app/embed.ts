/**
 * The file inside the pictures and music FileArt saves. Its bytes sit in the lowest bits of the
 * pixels or samples, where they change nothing anyone can see or hear, so a PNG or WAV dropped
 * back on the page gives the file back, the way an article does.
 *
 * Payload, before whitening:
 *
 *   0      7  "FileArt"
 *   7      1  version, 1
 *   8      1  flags: bit 0 set when the body is deflate-raw
 *   9      1  T, length of the theme id
 *   10     T  theme id, "author/style" in UTF-8
 *   10+T   4  file length, u32 LE
 *   14+T   4  body length, u32 LE
 *   18+T   4  CRC-32 of every byte above, continued over the file
 *   22+T      body: the file, deflated when that is smaller
 *
 * The whole payload is XORed with a fixed xorshift stream so the bits written are noise-like
 * whatever the file holds; a file of zeros would otherwise round soft gradients to coarser
 * steps and quiet sound to a coarser grid. Carrier values are R, G and B of each pixel in raster
 * order, or each 16-bit sample in file order. Each holds k bits of the stream, most significant
 * first, and moves to the nearest value with those low bits. k is the smallest that fits; the
 * reader tries each.
 */

import type { Artwork } from '../core/types.ts';
import { crc32, decodePng, deflate, encodePng, inflate, isPng, type Pixels } from '../render/png.ts';
import type { Session } from './client.ts';

const MAGIC = [0x46, 0x69, 0x6c, 0x65, 0x41, 0x72, 0x74];
const VERSION = 1;
const DEFLATED = 1;
/** Bytes before the theme id. */
const LEAD = 10;
/** Bytes after it, up to the body. */
const TAIL = 12;
const LONGEST_HEAD = LEAD + 255 + TAIL;

/** Most bits a colour value gives up. */
export const PICTURE_BITS = 2;
/** Most bits a 16-bit sample gives up. */
export const MUSIC_BITS = 4;

/** A file ready to be carried: its body is deflated when that is smaller. */
export interface Packed {
  file: Uint8Array;
  body: Uint8Array;
  deflated: boolean;
}

export interface Carried {
  medium: 'image' | 'music';
  /** "author/style" of the work that carried the file. */
  theme: string;
  bytes: Uint8Array;
}

export async function pack(file: Uint8Array): Promise<Packed> {
  const squeezed = await deflate(file, 'deflate-raw');
  return squeezed.length < file.length ? { file, body: squeezed, deflated: true } : { file, body: file, deflated: false };
}

/** XOR with a fixed xorshift32 stream from the first byte on; doing it twice undoes it. */
function whiten(bytes: Uint8Array): Uint8Array {
  let s = 0x46696c65;
  for (let i = 0; i < bytes.length; i += 4) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    for (let j = 0; j < 4 && i + j < bytes.length; j++) bytes[i + j] ^= s >>> (8 * j);
  }
  return bytes;
}

/** The payload for a packed file carried by a work of theme `theme`. */
export function seal({ file, body, deflated }: Packed, theme: string): Uint8Array {
  const id = new TextEncoder().encode(theme).subarray(0, 255);
  const head = LEAD + id.length + TAIL;
  const out = new Uint8Array(head + body.length);
  out.set(MAGIC);
  out[7] = VERSION;
  out[8] = deflated ? DEFLATED : 0;
  out[9] = id.length;
  out.set(id, LEAD);
  const view = new DataView(out.buffer);
  view.setUint32(head - 12, file.length, true);
  view.setUint32(head - 8, body.length, true);
  view.setUint32(head - 4, crc32(file, crc32(out.subarray(0, head - 4))), true);
  out.set(body, head);
  return whiten(out);
}

/** Length of seal(packed, theme), without building it. */
export function sealedSize(packed: Packed, theme: string): number {
  return LEAD + Math.min(255, new TextEncoder().encode(theme).length) + TAIL + packed.body.length;
}

type Values = Uint8Array | Int16Array;

/** Smallest k up to `most` with which `count` values hold `bytes` bytes, or 0. */
function bitsFor(count: number, bytes: number, most: number): number {
  for (let k = 1; k <= most; k++) if (count * k >= bytes * 8) return k;
  return 0;
}

/** Write `payload` into the low `k` bits of the first values, moving each to the nearest value in [min, max] with those bits. */
function hide(values: Values, payload: Uint8Array, k: number, min: number, max: number): void {
  const m = 1 << k;
  const mask = m - 1;
  const half = m >> 1;
  const count = Math.ceil((payload.length * 8) / k);
  if (count > values.length) throw new Error('Payload does not fit');
  let acc = 0;
  let bits = 0;
  let next = 0;
  for (let i = 0; i < count; i++) {
    if (bits < k) {
      acc = (acc << 8) | (next < payload.length ? payload[next] : 0);
      next++;
      bits += 8;
    }
    bits -= k;
    const want = (acc >>> bits) & mask;
    acc &= (1 << bits) - 1;
    const v = values[i];
    let d = want - (v & mask);
    if (d > half) d -= m;
    else if (d < -half) d += m;
    let w = v + d;
    if (w > max) w -= m;
    else if (w < min) w += m;
    values[i] = w;
  }
}

/** The first `n` bytes held in the low `k` bits of the values. */
function reveal(values: Values, k: number, n: number): Uint8Array {
  const mask = (1 << k) - 1;
  const out = new Uint8Array(n);
  let acc = 0;
  let bits = 0;
  for (let i = 0, j = 0; j < n; i++) {
    acc = (acc << k) | (values[i] & mask);
    bits += k;
    if (bits >= 8) {
      bits -= 8;
      out[j++] = acc >>> bits;
      acc &= (1 << bits) - 1;
    }
  }
  return out;
}

/** Whether the values open with a payload header at `k` bits each. */
function begins(values: Values, k: number): boolean {
  if (Math.floor((values.length * k) / 8) < LEAD) return false;
  const lead = whiten(reveal(values, k, LEAD));
  return MAGIC.every((b, i) => lead[i] === b) && lead[7] === VERSION && !(lead[8] & ~DEFLATED);
}

/** The file held at `k` bits per value, if the header, lengths and CRC all check out. */
async function open(values: Values, k: number, maxFile: number): Promise<{ theme: string; bytes: Uint8Array } | null> {
  if (!begins(values, k)) return null;
  const room = Math.floor((values.length * k) / 8);
  const head = LEAD + whiten(reveal(values, k, LEAD))[9] + TAIL;
  if (head > room) return null;
  const top = whiten(reveal(values, k, head));
  const view = new DataView(top.buffer);
  const size = view.getUint32(head - 12, true);
  const stored = view.getUint32(head - 8, true);
  const deflated = (top[8] & DEFLATED) !== 0;
  if (size > maxFile || head + stored > room || (!deflated && stored !== size)) return null;
  const all = whiten(reveal(values, k, head + stored));
  let file = all.subarray(head);
  if (deflated) {
    try {
      file = await inflate(file, 'deflate-raw', size + 1);
    } catch {
      return null;
    }
  }
  if (file.length !== size || crc32(file, crc32(all.subarray(0, head - 4))) !== view.getUint32(head - 4, true)) return null;
  return { theme: new TextDecoder().decode(all.subarray(LEAD, head - TAIL)), bytes: deflated ? file : file.slice() };
}

async function find(values: Values, most: number, maxFile: number): Promise<{ theme: string; bytes: Uint8Array } | null> {
  for (let k = 1; k <= most; k++) {
    const found = await open(values, k, maxFile);
    if (found) return found;
  }
  return null;
}

/* ---------------------------------------------------------------- pictures */

/** R, G and B of every pixel. */
function rgb({ channels, data }: Pixels): Uint8Array {
  if (channels === 3) return data;
  const out = new Uint8Array((data.length / 4) * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    out[j] = data[i];
    out[j + 1] = data[i + 1];
    out[j + 2] = data[i + 2];
  }
  return out;
}

/** RGBA laid over white, as RGB. */
function opaque(rgba: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array((rgba.length / 4) * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    const a = rgba[i + 3];
    for (let c = 0; c < 3; c++) out[j + c] = a === 255 ? rgba[i + c] : Math.round((rgba[i + c] * a + 255 * (255 - a)) / 255);
  }
  return out;
}

/** Pixel art scaled up by a whole factor without smoothing. */
function enlarge(pixels: Uint8ClampedArray, width: number, height: number, scale: number): Uint8ClampedArray {
  const w = width * scale;
  const out = new Uint8ClampedArray(w * height * scale * 4);
  for (let y = 0; y < height * scale; y++) {
    const row = Math.floor(y / scale) * width;
    for (let x = 0; x < w; x++) {
      const from = (row + Math.floor(x / scale)) * 4;
      out.set(pixels.subarray(from, from + 4), (y * w + x) * 4);
    }
  }
  return out;
}

/** Smallest size, keeping the shape of width × height, whose pixels hold `bytes` bytes. */
export function pictureSize(width: number, height: number, bytes: number): [number, number] {
  const per = 3 * PICTURE_BITS;
  if (width * height * per >= bytes * 8) return [width, height];
  for (let w = Math.ceil(width * Math.sqrt((bytes * 8) / (width * height * per))); ; w++) {
    const h = Math.round((w * height) / width);
    if (w * h * per >= bytes * 8) return [w, h];
  }
}

/**
 * The artwork as an opaque PNG carrying `payload`. Raster artworks use their own pixels, scaled
 * up by whole steps; an SVG is drawn by `draw` at the size asked for, which grows, keeping the
 * shape, when the artwork's own size cannot hold the payload at PICTURE_BITS bits per value.
 */
export async function picturePng(
  art: Artwork,
  payload: Uint8Array,
  draw: (width: number, height: number) => Promise<ArrayLike<number>>,
): Promise<{ png: Uint8Array; width: number; height: number; k: number }> {
  let width: number;
  let height: number;
  let rgba: ArrayLike<number>;
  if (art.kind === 'raster') {
    let scale = art.scale;
    while (art.width * art.height * scale * scale * 3 * PICTURE_BITS < payload.length * 8) scale++;
    [width, height] = [art.width * scale, art.height * scale];
    rgba = enlarge(art.pixels, art.width, art.height, scale);
  } else {
    [width, height] = pictureSize(art.width, art.height, payload.length);
    rgba = await draw(width, height);
  }
  const pixels = opaque(rgba);
  const k = bitsFor(pixels.length, payload.length, PICTURE_BITS);
  hide(pixels, payload, k, 0, 255);
  // Rows full of payload noise compress as well unfiltered, and two to three times faster.
  const noisy = Math.ceil(Math.ceil((payload.length * 8) / k) / (width * 3));
  const png = await encodePng({ width, height, channels: 3, data: pixels }, (y) => (y < noisy ? 0 : undefined));
  return { png, width, height, k };
}

async function fromPng(bytes: Uint8Array, maxFile: number): Promise<{ theme: string; bytes: Uint8Array } | null> {
  // The header sits in the top rows; look there before decoding all of a large picture.
  const top = await decodePng(bytes, Math.ceil((LONGEST_HEAD * 8) / 3));
  if (!top) return null;
  const head = rgb(top);
  const ks = [1, 2].filter((k) => k <= PICTURE_BITS && begins(head, k));
  if (!ks.length) return null;
  const all = await decodePng(bytes);
  if (!all) return null;
  const values = rgb(all);
  for (const k of ks) {
    const found = await open(values, k, maxFile);
    if (found) return found;
  }
  return null;
}

/* ------------------------------------------------------------------- music */

function ascii(bytes: Uint8Array, at: number): string {
  return String.fromCharCode(...bytes.subarray(at, at + 4));
}

interface SamplesAt {
  offset: number;
  /** Samples, counting every channel. */
  count: number;
  /** 16, 24 or 32. */
  bits: number;
  float: boolean;
}

/**
 * Where the samples of a WAV are: 16-, 24- or 32-bit integer PCM, or 32-bit float. Null for any
 * other file. FileArt writes 16-bit; the others are what an editor may save it as, unchanged.
 */
function samplesAt(bytes: Uint8Array): SamplesAt | null {
  if (bytes.length < 12 || ascii(bytes, 0) !== 'RIFF' || ascii(bytes, 8) !== 'WAVE') return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let kind: { bits: number; float: boolean } | null = null;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const id = ascii(bytes, at);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === 'fmt ') {
      if (size < 16 || body + 16 > bytes.length) return null;
      let format = view.getUint16(body, true);
      if (format === 0xfffe && size >= 26 && body + 26 <= bytes.length) format = view.getUint16(body + 24, true);
      const bits = view.getUint16(body + 14, true);
      if (format === 1 && (bits === 16 || bits === 24 || bits === 32)) kind = { bits, float: false };
      else if (format === 3 && bits === 32) kind = { bits, float: true };
      else return null;
    } else if (id === 'data') {
      return kind ? { offset: body, count: Math.floor(Math.min(size, bytes.length - body) / (kind.bits / 8)), ...kind } : null;
    }
    at = body + size + (size & 1);
  }
  return null;
}

/** The samples as 16-bit values: the top 16 bits of wider ones, float scaled by 32768. */
function pcm16(bytes: Uint8Array, at: SamplesAt): Int16Array {
  if (at.bits === 16) return int16(bytes, at);
  const out = new Int16Array(at.count);
  const view = new DataView(bytes.buffer, bytes.byteOffset + at.offset, at.count * (at.bits / 8));
  if (at.float) {
    for (let i = 0; i < at.count; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(view.getFloat32(i * 4, true) * 32768)));
  } else {
    const step = at.bits / 8;
    for (let i = 0; i < at.count; i++) out[i] = view.getInt16(i * step + step - 2, true);
  }
  return out;
}

/** The samples as Int16, sharing memory when they are aligned (WAV is little-endian, as every browser is). */
function int16(bytes: Uint8Array, { offset, count }: SamplesAt): Int16Array {
  const start = bytes.byteOffset + offset;
  return start % 2 ? new Int16Array(bytes.slice(offset, offset + count * 2).buffer) : new Int16Array(bytes.buffer, start, count);
}

/** Payload bytes a WAV can carry at MUSIC_BITS bits per sample. */
export function wavRoom(wav: ArrayBuffer): number {
  const at = samplesAt(new Uint8Array(wav));
  return at?.bits === 16 && !at.float ? Math.floor((at.count * MUSIC_BITS) / 8) : 0;
}

/** A copy of the WAV carrying `payload`, or null when its samples cannot hold it. */
export function wavWith(wav: ArrayBuffer, payload: Uint8Array): { wav: ArrayBuffer; k: number } | null {
  const copy = wav.slice(0);
  const bytes = new Uint8Array(copy);
  const found = samplesAt(bytes);
  const at = found?.bits === 16 && !found.float ? found : null;
  const k = at ? bitsFor(at.count, payload.length, MUSIC_BITS) : 0;
  if (!at || !k) return null;
  const samples = int16(bytes, at);
  hide(samples, payload, k, -32768, 32767);
  // Samples at an odd offset were worked on in a copy.
  if (samples.buffer !== copy) bytes.set(new Uint8Array(samples.buffer), at.offset);
  return { wav: copy, k };
}

/* ---------------------------------------------------------------- reading */

/** The file inside a PNG or WAV that FileArt saved, or null when `bytes` carries none. */
export async function extract(bytes: Uint8Array, maxFile: number): Promise<Carried | null> {
  try {
    if (isPng(bytes)) {
      const found = await fromPng(bytes, maxFile);
      return found && { medium: 'image', ...found };
    }
    const at = samplesAt(bytes);
    if (at) {
      const found = await find(pcm16(bytes, at), MUSIC_BITS, maxFile);
      return found && { medium: 'music', ...found };
    }
  } catch {
    // A damaged picture or WAV is read as an ordinary file.
  }
  return null;
}

/**
 * The file inside a picture's pixels, as R, G, B per pixel: for a FileArt PNG that was saved
 * again without loss in another format (BMP, lossless WebP, another PNG encoder), which the
 * browser decodes.
 */
export async function fromPixels(rgb: Uint8Array, maxFile: number): Promise<Carried | null> {
  const found = await find(rgb, PICTURE_BITS, maxFile);
  return found && { medium: 'image', ...found };
}

/* ------------------------------------------------------------------- page */

const packs = new WeakMap<Session, Promise<Packed>>();

/** The file behind a session's works, packed for carrying; worked out once per session. */
export function packedFile(session: Session): Promise<Packed> {
  let packed = packs.get(session);
  if (!packed) {
    packed = fileOf(session).then(pack);
    packed.catch(() => packs.delete(session));
    packs.set(session, packed);
  }
  return packed;
}

/** The file the works are made from: the one read back from a dropped work, or the one opened. */
async function fileOf(session: Session): Promise<Uint8Array> {
  const { restored } = await session.summary;
  if (restored) return restored.bytes;
  return new Uint8Array(await session.file.arrayBuffer());
}
