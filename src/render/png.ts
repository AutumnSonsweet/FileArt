/**
 * PNG written and read in plain TypeScript. The browser's own codecs may adjust values (colour
 * management, premultiplied alpha), and a picture that carries a file needs every value exact.
 * Only what FileArt needs is supported: 8-bit RGB or RGBA, not interlaced.
 */

/** 8-bit pixels row by row, RGB when `channels` is 3 and RGBA when 4. */
export interface Pixels {
  width: number;
  /** Rows in `data`; fewer than the picture has when only its top was decoded. */
  height: number;
  channels: 3 | 4;
  data: Uint8Array;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Largest pixel buffer decoded, so a forged header cannot ask for gigabytes. */
const MAX_RAW = 1 << 28;

/** IDAT chunks are cut to this size, as most encoders do. */
const IDAT_SIZE = 1 << 20;

const CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC[n] = c >>> 0;
}

/** CRC-32 as PNG and ZIP use it. Pass the CRC of earlier bytes as `crc` to continue it. */
export function crc32(bytes: Uint8Array, crc = 0): number {
  let c = ~crc;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

export function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && SIGNATURE.every((b, i) => bytes[i] === b);
}

/** A stream that hands out `data` in slices, so a reader that stops early stops the work too. */
function slices(data: Uint8Array, size = 1 << 16): ReadableStream<Uint8Array<ArrayBuffer>> {
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at >= data.length) controller.close();
      else controller.enqueue(data.subarray(at, (at += size)) as Uint8Array<ArrayBuffer>);
    },
  });
}

/** Run `data` through a (de)compression stream, keeping at most `limit` bytes of output. */
async function pump(data: Uint8Array, stream: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array> {
  const reader = slices(data).pipeThrough(stream).getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  while (n < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    n += value.length;
  }
  if (n >= limit) void reader.cancel().catch(() => {});
  const out = new Uint8Array(Math.min(n, limit));
  let at = 0;
  for (const p of parts) {
    const take = Math.min(p.length, out.length - at);
    out.set(take < p.length ? p.subarray(0, take) : p, at);
    at += take;
  }
  return out;
}

export function deflate(data: Uint8Array, format: 'deflate' | 'deflate-raw'): Promise<Uint8Array> {
  return pump(data, new CompressionStream(format), Infinity);
}

/** Inflate up to `limit` bytes; throws on corrupt or truncated data before that point. */
export function inflate(data: Uint8Array, format: 'deflate' | 'deflate-raw', limit = Infinity): Promise<Uint8Array> {
  return pump(data, new DecompressionStream(format), limit);
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Filter one row with filter `type` into `out`; returns the usual score, the sum of |signed bytes|. */
function filterRow(type: number, cur: Uint8Array, prev: Uint8Array, bpp: number, out: Uint8Array): number {
  let score = 0;
  for (let i = 0; i < cur.length; i++) {
    const a = i >= bpp ? cur[i - bpp] : 0;
    const b = prev[i];
    let v = cur[i];
    if (type === 1) v -= a;
    else if (type === 2) v -= b;
    else if (type === 3) v -= (a + b) >> 1;
    else if (type === 4) v -= paeth(a, b, i >= bpp ? prev[i - bpp] : 0);
    v &= 255;
    out[i] = v;
    score += v < 128 ? v : 256 - v;
  }
  return score;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/**
 * Encode pixels as PNG. Each row gets the filter that scores lowest, as libpng does, unless
 * `filter` (0 to 4) fixes one for every row, or names one for some rows and undefined for the rest.
 */
export async function encodePng({ width, height, channels, data }: Pixels, filter?: number | ((row: number) => number | undefined)): Promise<Uint8Array> {
  const stride = width * channels;
  if (data.length !== stride * height) throw new Error('Pixel data does not match the size');
  const raw = new Uint8Array((stride + 1) * height);
  const zero = new Uint8Array(stride);
  const trial = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const cur = data.subarray(y * stride, (y + 1) * stride);
    const prev = y ? data.subarray((y - 1) * stride, y * stride) : zero;
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const fixed = typeof filter === 'function' ? filter(y) : filter;
    let best = fixed ?? 0;
    if (fixed === undefined) {
      let low = Infinity;
      for (let type = 0; type < 5; type++) {
        const score = filterRow(type, cur, prev, channels, trial);
        if (score < low) [low, best] = [score, type];
      }
    }
    filterRow(best, cur, prev, channels, row);
    raw[y * (stride + 1)] = best;
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, channels === 3 ? 2 : 6, 0, 0, 0], 8);
  const zlib = await deflate(raw, 'deflate');
  const parts = [Uint8Array.from(SIGNATURE), chunk('IHDR', header)];
  for (let at = 0; at < zlib.length; at += IDAT_SIZE) parts.push(chunk('IDAT', zlib.subarray(at, at + IDAT_SIZE)));
  parts.push(chunk('IEND', new Uint8Array(0)));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/**
 * Decode a PNG, or only the rows that hold its first `pixels` pixels. Returns null for anything
 * but an 8-bit RGB or RGBA picture without interlacing; throws when such a picture is damaged.
 */
export async function decodePng(bytes: Uint8Array, pixels = Infinity): Promise<Pixels | null> {
  if (!isPng(bytes)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  let channels: 3 | 4 = 3;
  const idat: Uint8Array[] = [];
  let at = 8;
  for (let first = true; ; first = false) {
    if (at + 8 > bytes.length) throw new Error('PNG ends early');
    const length = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (body.length !== length) throw new Error('PNG ends early');
    if (first !== (type === 'IHDR')) throw new Error('PNG must start with IHDR');
    if (type === 'IHDR') {
      if (length !== 13) throw new Error('Bad IHDR');
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      const [depth, color, compression, filter, interlace] = body.subarray(8, 13);
      if (depth !== 8 || (color !== 2 && color !== 6) || compression || filter || interlace) return null;
      channels = color === 2 ? 3 : 4;
      if (!width || !height || (width * channels + 1) * height > MAX_RAW) return null;
    } else if (type === 'IDAT') {
      idat.push(body);
    } else if (type === 'IEND') {
      break;
    }
    at += 12 + length;
  }
  const stride = width * channels;
  const n = Math.min(height, Math.ceil(pixels / width));
  const zlib = new Uint8Array(idat.reduce((s, p) => s + p.length, 0));
  idat.reduce((s, p) => (zlib.set(p, s), s + p.length), 0);
  const raw = await inflate(zlib, 'deflate', (stride + 1) * n);
  if (raw.length < (stride + 1) * n) throw new Error('PNG data ends early');

  const data = new Uint8Array(stride * n);
  const bpp = channels;
  for (let y = 0; y < n; y++) {
    const type = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const o = y * stride;
    const p = o - stride;
    switch (type) {
      case 0:
        data.set(line, o);
        break;
      case 1:
        for (let i = 0; i < stride; i++) data[o + i] = line[i] + (i >= bpp ? data[o + i - bpp] : 0);
        break;
      case 2:
        for (let i = 0; i < stride; i++) data[o + i] = line[i] + (y ? data[p + i] : 0);
        break;
      case 3:
        for (let i = 0; i < stride; i++) data[o + i] = line[i] + (((i >= bpp ? data[o + i - bpp] : 0) + (y ? data[p + i] : 0)) >> 1);
        break;
      case 4:
        for (let i = 0; i < stride; i++) {
          const a = i >= bpp ? data[o + i - bpp] : 0;
          const b = y ? data[p + i] : 0;
          const c = y && i >= bpp ? data[p + i - bpp] : 0;
          data[o + i] = line[i] + paeth(a, b, c);
        }
        break;
      default:
        throw new Error(`Unknown PNG filter ${type}`);
    }
  }
  return { width, height: n, channels, data };
}
