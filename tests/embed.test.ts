import { deflateSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { encodePng as nodePng } from '../scripts/png.ts';
import { MUSIC_BITS, extract, pack, pictureSize, picturePng, seal, sealedSize, wavRoom, wavWith } from '../src/app/embed.ts';
import { toPcm16 } from '../src/app/flac.ts';
import { MAX_BYTES } from '../src/app/protocol.ts';
import { Rng } from '../src/core/rng.ts';
import type { Artwork } from '../src/core/types.ts';
import { encodeWav } from '../src/render/audio/export.ts';
import { crc32, decodePng, encodePng } from '../src/render/png.ts';

const THEME = 'fileart/kaleido';

function random(n: number, seed = 7): Uint8Array {
  const rng = new Rng(seed);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = rng.next() & 255;
  return out;
}

/** A soft gradient with a few saturated stripes, like a drawn picture. */
function gradient(width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      out[i] = (x * 255) / width;
      out[i + 1] = (y * 255) / height;
      out[i + 2] = (x + y) % 97 < 8 ? 255 : (x * y) % 256 < 4 ? 0 : 128;
      out[i + 3] = 255;
    }
  return out;
}

const svgArt = (width = 300, height = 375): Artwork => ({ kind: 'svg', width, height, svg: '<svg/>' });
const draw = async (w: number, h: number) => gradient(w, h);

/** Stereo music-like sound: a few partials with an envelope, and a second of silence at each end. */
function music(seconds: number): ArrayBuffer {
  const sampleRate = 44100;
  const n = Math.round(seconds * sampleRate);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (let i = sampleRate; i < n - sampleRate; i++) {
    const t = i / sampleRate;
    const env = 0.5 + 0.4 * Math.sin(t * 0.7);
    const v = env * (0.4 * Math.sin(2 * Math.PI * 220 * t) + 0.15 * Math.sin(2 * Math.PI * 330 * t) + 0.08 * Math.sin(2 * Math.PI * 660 * t));
    left[i] = v;
    right[i] = 0.9 * v;
  }
  return encodeWav({ left, right, sampleRate });
}

async function intoPicture(file: Uint8Array, art = svgArt()) {
  return picturePng(art, seal(await pack(file), THEME), draw);
}

async function intoWav(file: Uint8Array, wav: ArrayBuffer) {
  return wavWith(wav, seal(await pack(file), THEME));
}

const samples = (wav: ArrayBuffer) => new Int16Array(wav, 44);

describe('png', () => {
  const width = 37;
  const height = 23;
  const rgb = random(width * height * 3, 3);

  it.each([0, 1, 2, 3, 4, undefined])('round-trips RGB through filter %s', async (filter) => {
    const png = await encodePng({ width, height, channels: 3, data: rgb }, filter);
    const raw = inflateSync(png.subarray(41, png.length - 16));
    const types = Array.from({ length: height }, (_, y) => raw[y * (width * 3 + 1)]);
    if (filter !== undefined) expect(new Set(types)).toEqual(new Set([filter]));
    const back = await decodePng(png);
    expect(back).toMatchObject({ width, height, channels: 3 });
    expect(Buffer.compare(back!.data, rgb)).toBe(0);
  });

  it('reads RGBA written by an independent encoder', async () => {
    const rgba = new Uint8ClampedArray(random(width * height * 4, 4));
    const back = await decodePng(nodePng(rgba, width, height));
    expect(back?.channels).toBe(4);
    expect(Buffer.compare(back!.data, new Uint8Array(rgba.buffer))).toBe(0);
  });

  it('undoes each filter as the PNG spec defines it', async () => {
    // Two RGB pixels by two rows, with each filter worked out by hand.
    const pixels = Uint8Array.of(10, 20, 30, 40, 50, 60, 15, 25, 35, 100, 90, 80);
    const rows: Record<number, number[][]> = {
      1: [[10, 20, 30, 30, 30, 30], [15, 25, 35, 85, 65, 45]],
      2: [[10, 20, 30, 40, 50, 60], [5, 5, 5, 60, 40, 20]],
      // Average: left + up, halved and floored.
      3: [[10, 20, 30, 35, 40, 45], [10, 15, 20, 73, 53, 33]],
      // Paeth predicts left along the first row and up along the second.
      4: [[10, 20, 30, 30, 30, 30], [5, 5, 5, 60, 40, 20]],
    };
    for (const [type, [a, b]] of Object.entries(rows)) {
      const raw = Uint8Array.from([Number(type), ...a, Number(type), ...b]);
      const ihdr = Buffer.alloc(13);
      ihdr.writeUInt32BE(2, 0);
      ihdr.writeUInt32BE(2, 4);
      ihdr.set([8, 2, 0, 0, 0], 8);
      const back = await decodePng(handMade(ihdr, deflateSync(raw)));
      expect([...back!.data], `filter ${type}`).toEqual([...pixels]);
    }
  });

  it('decodes only the top rows when asked', async () => {
    const png = await encodePng({ width, height, channels: 3, data: rgb });
    const top = await decodePng(png, width * 2 + 1);
    expect(top?.height).toBe(3);
    expect(Buffer.compare(top!.data, rgb.subarray(0, width * 3 * 3))).toBe(0);
  });

  it('leaves other kinds of PNG alone', async () => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(2, 0);
    ihdr.writeUInt32BE(2, 4);
    ihdr.set([16, 2, 0, 0, 0], 8);
    expect(await decodePng(handMade(ihdr, deflateSync(new Uint8Array(26))))).toBeNull();
    ihdr.set([8, 3, 0, 0, 0], 8);
    expect(await decodePng(handMade(ihdr, deflateSync(new Uint8Array(6))))).toBeNull();
    expect(await decodePng(new TextEncoder().encode('not a picture'))).toBeNull();
  });
});

/** A PNG put together by hand: signature, IHDR, one IDAT, IEND. */
function handMade(ihdr: Uint8Array, idat: Uint8Array): Uint8Array {
  const chunk = (type: string, data: Uint8Array) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'latin1');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])));
    return Buffer.concat([head, data, crc]);
  };
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', new Uint8Array(0))]);
}

describe('pictures carry files', () => {
  it.each([
    ['empty', 0],
    ['1 byte', 1],
    ['random 100 KB', 100 * 1024],
    ['random 3 MB', 3 * 1024 * 1024],
  ])('%s comes back exactly', async (_, n) => {
    const file = random(n);
    const { png, width, height, k } = await intoPicture(file);
    const found = await extract(png, MAX_BYTES);
    expect(found?.medium).toBe('image');
    expect(found?.theme).toBe(THEME);
    expect(Buffer.compare(found!.bytes, file)).toBe(0);
    // 300 × 375 holds 82 KB at 2 bits; past that the picture grows and keeps its 4:5 shape.
    if (n < 40_000) expect([width, height, k]).toEqual([300, 375, 1]);
    else expect(Math.abs(width / height - 0.8)).toBeLessThan(0.002);
  });

  it('squeezes files that compress, so they need fewer bits', async () => {
    const text = new TextEncoder().encode('All work and no play makes Jack a dull boy.\n'.repeat(4000));
    const packed = await pack(text);
    expect(packed.deflated).toBe(true);
    const { width, k } = await intoPicture(text);
    expect([width, k]).toEqual([300, 1]);
    expect(Buffer.compare((await extract((await intoPicture(text)).png, MAX_BYTES))!.bytes, text)).toBe(0);
  });

  it('works on pixel art at its own pixels, scaled up by whole steps', async () => {
    const pixels = gradient(16, 8);
    pixels[3] = 0;
    const art: Artwork = { kind: 'raster', width: 16, height: 8, scale: 4, pixels };
    const small = await intoPicture(random(10), art);
    expect([small.width, small.height]).toEqual([64, 32]);
    const decoded = await decodePng(small.png);
    // The transparent pixel is laid over white; rows past the payload keep their colours exactly.
    expect([...decoded!.data.subarray(0, 3)].every((v) => v >= 254)).toBe(true);
    expect([...decoded!.data.subarray((64 * 31 + 4) * 3, (64 * 31 + 5) * 3)]).toEqual([...pixels.subarray(452, 455)]);
    const file = random(5000);
    const big = await intoPicture(file, art);
    expect(big.width / 16).toBe(Math.round(big.width / 16));
    expect(big.width / big.height).toBe(2);
    expect(Buffer.compare((await extract(big.png, MAX_BYTES))!.bytes, file)).toBe(0);
  });

  it('sizes pictures as small as will do', () => {
    expect(pictureSize(1200, 1500, 1_350_000)).toEqual([1200, 1500]);
    const [w, h] = pictureSize(1200, 1500, 10 * 1024 * 1024 + 40);
    expect(w * h * 6).toBeGreaterThanOrEqual((10 * 1024 * 1024 + 40) * 8);
    expect((w - 1) * Math.round(((w - 1) * 1500) / 1200) * 6).toBeLessThan((10 * 1024 * 1024 + 40) * 8);
    expect(Math.abs(w / h - 0.8)).toBeLessThan(0.001);
  });

  it('changes each colour value by at most 1 at 1 bit, 2 at 2 bits (3 at pure black or white)', async () => {
    for (const [n, bits, most] of [[30_000, 1, 1], [70_000, 2, 3]] as const) {
      const { png, k } = await intoPicture(random(n));
      expect(k).toBe(bits);
      const after = (await decodePng(png))!.data;
      const before = gradient(300, 375);
      let max = 0;
      for (let i = 0, j = 0; j < after.length; i += 4, j += 3) for (let c = 0; c < 3; c++) max = Math.max(max, Math.abs(after[j + c] - before[i + c]));
      expect(max).toBeLessThanOrEqual(most);
    }
  });

  it('rejects a damaged payload', async () => {
    const file = random(2000);
    const { png, width, height } = await intoPicture(file);
    const pixels = (await decodePng(png))!;
    // One low bit in the middle of the file's bytes.
    pixels.data[9000] ^= 1;
    expect(await extract(await encodePng(pixels), MAX_BYTES)).toBeNull();
    pixels.data[9000] ^= 1;
    expect((await extract(await encodePng(pixels), MAX_BYTES))?.bytes.length).toBe(2000);
    // The header's first bit.
    pixels.data[0] ^= 1;
    expect(await extract(await encodePng(pixels), MAX_BYTES)).toBeNull();
    expect([width, height]).toEqual([300, 375]);
  });

  it('rejects a damaged deflated body without throwing', async () => {
    const text = new TextEncoder().encode('abc '.repeat(5000));
    const { png } = await intoPicture(text);
    const pixels = (await decodePng(png))!;
    for (let i = 400; i < 600; i++) pixels.data[i] ^= 1;
    expect(await extract(await encodePng(pixels), MAX_BYTES)).toBeNull();
  });

  it('refuses files over the size limit', async () => {
    const { png } = await intoPicture(random(5000));
    expect(await extract(png, 4999)).toBeNull();
    expect(await extract(png, 5000)).not.toBeNull();
  });

  it('finds nothing in ordinary pictures', async () => {
    expect(await extract(nodePng(gradient(300, 200), 300, 200), MAX_BYTES)).toBeNull();
    expect(await extract(nodePng(new Uint8ClampedArray(random(300 * 200 * 4)), 300, 200), MAX_BYTES)).toBeNull();
    expect(await extract(await encodePng({ width: 300, height: 200, channels: 3, data: random(300 * 200 * 3) }), MAX_BYTES)).toBeNull();
  });
});

describe('music carries files', () => {
  const short = music(30);

  it.each([
    ['empty', 0, 30, 1],
    ['1 byte', 1, 30, 1],
    ['random 100 KB', 100 * 1024, 30, 1],
    ['random 600 KB', 600 * 1024, 30, 2],
    ['random 3 MB', 3 * 1024 * 1024, 120, 3],
    ['random 5 MB', 5 * 1024 * 1024, 120, 4],
  ])('%s comes back exactly', async (_, n, seconds, bits) => {
    const file = random(n, n);
    const wav = seconds === 30 ? short : music(seconds);
    const carried = await intoWav(file, wav);
    expect(carried?.k).toBe(bits);
    expect(carried!.wav.byteLength).toBe(wav.byteLength);
    expect(Buffer.compare(new Uint8Array(carried!.wav, 0, 44), new Uint8Array(wav, 0, 44))).toBe(0);
    const found = await extract(new Uint8Array(carried!.wav), MAX_BYTES);
    expect(found?.medium).toBe('music');
    expect(found?.theme).toBe(THEME);
    expect(Buffer.compare(found!.bytes, file)).toBe(0);
  });

  it('says when a piece is too short for the file', async () => {
    const room = wavRoom(short);
    expect(room).toBe(Math.floor((samples(short).length * MUSIC_BITS) / 8));
    const packed = await pack(random(room));
    expect(sealedSize(packed, THEME)).toBe(seal(packed, THEME).length);
    expect(sealedSize(packed, THEME)).toBeGreaterThan(room);
    expect(wavWith(short, seal(packed, THEME))).toBeNull();
  });

  it('adds noise far below the music', async () => {
    const before = samples(short);
    let signal = 0;
    for (const v of before) signal += v * v;
    const level = 10 * Math.log10(signal / before.length / 32768 ** 2);
    for (const [n, bits, floor] of [[300_000, 1, -92], [600_000, 2, -87], [900_000, 3, -81], [1_300_000, 4, -75]] as const) {
      const carried = (await intoWav(random(n), short))!;
      expect(carried.k).toBe(bits);
      const after = samples(carried.wav);
      let noise = 0;
      let max = 0;
      const used = Math.ceil(((n + 37) * 8) / bits);
      for (let i = 0; i < used; i++) {
        const d = after[i] - before[i];
        noise += d * d;
        max = Math.max(max, Math.abs(d));
      }
      const dbfs = 10 * Math.log10(noise / used / 32768 ** 2);
      expect(max).toBeLessThanOrEqual(1 << (bits - 1));
      expect(dbfs).toBeLessThan(floor);
      expect(level - dbfs).toBeGreaterThan(55);
    }
  });

  it('rejects a damaged payload', async () => {
    const carried = (await intoWav(random(5000), short))!;
    const pcm = samples(carried.wav);
    pcm[20_000] ^= 1;
    expect(await extract(new Uint8Array(carried.wav), MAX_BYTES)).toBeNull();
    pcm[20_000] ^= 1;
    expect(await extract(new Uint8Array(carried.wav), MAX_BYTES)).not.toBeNull();
  });

  it('reads a WAV saved again with 24-bit, 32-bit or float samples', async () => {
    const file = random(20_000, 3);
    const carried = (await intoWav(file, short))!;
    const pcm = samples(carried.wav);
    const resave = (format: number, width: number, put: (view: DataView, at: number, v: number) => void) => {
      const out = new ArrayBuffer(44 + pcm.length * width);
      const view = new DataView(out);
      new Uint8Array(out).set(new Uint8Array(carried.wav, 0, 44));
      view.setUint32(4, out.byteLength - 8, true);
      view.setUint16(20, format, true);
      view.setUint32(28, 44100 * 2 * width, true);
      view.setUint16(32, 2 * width, true);
      view.setUint16(34, width * 8, true);
      view.setUint32(40, pcm.length * width, true);
      pcm.forEach((v, i) => put(view, 44 + i * width, v));
      return new Uint8Array(out);
    };
    const wider = [
      resave(1, 3, (view, at, v) => {
        view.setUint8(at, 0);
        view.setInt16(at + 1, v, true);
      }),
      resave(1, 4, (view, at, v) => view.setInt32(at, v * 65536, true)),
      resave(3, 4, (view, at, v) => view.setFloat32(at, v / 32768, true)),
    ];
    for (const wav of wider) expect(Buffer.compare((await extract(wav, MAX_BYTES))!.bytes, file)).toBe(0);
  });

  it('finds nothing in ordinary WAVs or other files', async () => {
    expect(await extract(new Uint8Array(short), MAX_BYTES)).toBeNull();
    const hiss = encodeWav({ left: Float32Array.from(random(44100), (b) => b / 128 - 1), right: new Float32Array(44100), sampleRate: 44100 });
    expect(await extract(new Uint8Array(hiss), MAX_BYTES)).toBeNull();
    expect(await extract(random(100_000), MAX_BYTES)).toBeNull();
    expect(await extract(new TextEncoder().encode('RIFF....WAVEfmt '), MAX_BYTES)).toBeNull();
  });
});

describe('samples decoded from FLAC', () => {
  // Every 16-bit value, quiet and loud, in two channels.
  const every = Int16Array.from({ length: 65536 }, (_, i) => i - 32768);
  const reversed = every.slice().reverse();
  const floats = (samples: Int16Array, positive: number) => Float32Array.from(samples, (v) => (v > 0 ? v / positive : v / 32768));
  const interleaved = Int16Array.from({ length: 131072 }, (_, i) => (i & 1 ? reversed : every)[i >> 1]);

  it('come back exactly when the browser divides by 32768', () => {
    expect(toPcm16([floats(every, 32768), floats(reversed, 32768)])).toEqual(interleaved);
  });

  it('come back exactly when positive samples were divided by 32767, as Chromium does', () => {
    expect(toPcm16([floats(every, 32767), floats(reversed, 32767)])).toEqual(interleaved);
  });

  it('are nothing for no channels', () => {
    expect(toPcm16([])).toEqual(new Int16Array(0));
  });
});
