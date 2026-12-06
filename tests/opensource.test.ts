import { createHash } from 'node:crypto';
import { toSvg } from 'jdenticon';
import { describe, expect, it } from 'vitest';
import { opensource } from '../src/authors/opensource/index.ts';
import { bin2png } from '../src/authors/opensource/bin2png.ts';
import { binvis } from '../src/authors/opensource/binvis.ts';
import { LOCAL } from '../src/authors/opensource/chiptunomatic.ts';
import { renderFractal } from '../src/authors/opensource/fractal-hash.ts';
import { randomart } from '../src/authors/opensource/randomart.ts';
import { hex, sha256 } from '../src/authors/opensource/sha256.ts';
import { profileFile } from '../src/core/profile.ts';
import type { Artwork, Score } from '../src/core/types.ts';
import { noise } from '../src/samples.ts';
import { poemsZip } from './fixtures.ts';

const MB10 = 10 * 1024 * 1024;
const big = noise(MB10, 99);
const bigProfile = profileFile(big);

function fnv(values: ArrayLike<number>): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < values.length; i++) h = Math.imul(h ^ values[i], 0x01000193);
  return h >>> 0;
}

function image(style: string, bytes: Uint8Array): Artwork {
  return opensource.image!.read({ bytes, profile: profileFile(bytes), style });
}

function music(style: string, bytes: Uint8Array): Score {
  return opensource.music!.read({ bytes, profile: profileFile(bytes), style });
}

function same(a: Artwork | Score, b: Artwork | Score): boolean {
  if ('kind' in a && 'kind' in b) {
    if (a.kind === 'svg' && b.kind === 'svg') return a.svg === b.svg;
    if (a.kind === 'raster' && b.kind === 'raster') return a.width === b.width && fnv(a.pixels) === fnv(b.pixels);
    return false;
  }
  const [x, y] = [a as Score, b as Score];
  return fnv(new Uint8Array(x.audio!.samples.buffer)) === fnv(new Uint8Array(y.audio!.samples.buffer)) && JSON.stringify(x.tracks) === JSON.stringify(y.tracks);
}

const IMAGES = opensource.image!.styles.map((s) => s.id);
const MUSIC = opensource.music!.styles.map((s) => s.id);

describe('open-source themes', () => {
  it('offers the expected styles, each credited', () => {
    expect(IMAGES).toEqual(['jdenticon', 'fractal-hash', 'bin2png', 'binvis', 'randomart']);
    expect(MUSIC).toEqual(['fractal-hash', 'raw']);
    for (const s of [...opensource.image!.styles, ...opensource.music!.styles]) {
      expect(s.credit?.url).toMatch(/^https:\/\//);
      expect(s.name.zh.length && s.name.en.length).toBeTruthy();
    }
  });

  it('keeps Chiptunomatic out of tests and Node', () => {
    expect(LOCAL).toBe(false);
    expect(MUSIC.some((id) => id.startsWith('chiptunomatic'))).toBe(false);
  });

  it.each(IMAGES)('picture %s is deterministic', (style) => {
    const bytes = poemsZip();
    expect(same(image(style, bytes), image(style, bytes.slice()))).toBe(true);
  });

  it.each(MUSIC)('sound %s is deterministic', (style) => {
    const bytes = poemsZip();
    expect(same(music(style, bytes), music(style, bytes.slice()))).toBe(true);
  });

  it.each(IMAGES)('picture %s handles 0 bytes and 10 MB quickly', (style) => {
    for (const bytes of [new Uint8Array(0), big]) {
      const started = performance.now();
      const art = opensource.image!.read({ bytes, profile: bytes === big ? bigProfile : profileFile(bytes), style });
      expect(performance.now() - started).toBeLessThan(3000);
      if (art.kind === 'raster') expect(art.pixels.length).toBe(art.width * art.height * 4);
      else expect(art.svg).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it.each(MUSIC)('sound %s handles 0 bytes and 10 MB quickly', (style) => {
    for (const bytes of [new Uint8Array(0), big]) {
      const started = performance.now();
      const score = opensource.music!.read({ bytes, profile: bytes === big ? bigProfile : profileFile(bytes), style });
      expect(performance.now() - started).toBeLessThan(3000);
      const { samples, rate } = score.audio!;
      expect(samples.length / rate).toBeLessThanOrEqual(60);
      let peak = 0;
      for (const x of samples) peak = Math.max(peak, Math.abs(x));
      expect(peak).toBeLessThanOrEqual(1);
      expect(score.beats).toBeGreaterThan(0);
    }
  });

  it('one changed byte changes the hash pictures and the byte pictures', () => {
    // binvis is left out: it colours bytes by class, and 0x41 and 0x40 are both printable.
    const a = poemsZip();
    const b = a.slice();
    b[100] ^= 1;
    for (const style of ['jdenticon', 'fractal-hash', 'randomart', 'bin2png']) expect(same(image(style, a), image(style, b)), style).toBe(false);
  });
});

describe('sha256', () => {
  it('matches node:crypto', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000, 70_001]) {
      const bytes = noise(n, n + 1);
      expect(hex(sha256(bytes))).toBe(createHash('sha256').update(bytes).digest('hex'));
    }
  });
});

describe('Jdenticon', () => {
  it('draws the icon of the file hash', () => {
    const bytes = poemsZip();
    const art = image('jdenticon', bytes);
    expect(art).toMatchObject({ kind: 'svg', width: 512, height: 512 });
    expect((art as { svg: string }).svg).toBe(toSvg(createHash('sha256').update(bytes).digest('hex'), 512));
  });
});

describe('Fractal-Hash', () => {
  it('draws 512 pixels square', () => {
    expect(image('fractal-hash', poemsZip())).toMatchObject({ kind: 'raster', width: 512, height: 512 });
  });

  // Upstream's examples/gallery/compare-v1.0.*.png, made with `fractal-hash --format png --size 256`,
  // match these renders pixel for pixel (a Julia set and an L-system).
  it.each([['v1.0.0', 0x2e0f8f9e], ['v1.0.1', 0x42e6d298]] as const)('renders %s as upstream does', (input, print) => {
    const { pixels } = renderFractal(sha256(new TextEncoder().encode(input)), 256);
    expect(fnv(pixels)).toBe(print);
  });

  it('plays three seconds at 44.1 kHz, with the melody shown as a silent track', () => {
    const s = music('fractal-hash', poemsZip());
    expect(s.audio!.rate).toBe(44100);
    expect(s.audio!.samples.length).toBe(3 * 44100);
    expect(s.tracks).toHaveLength(1);
    expect(s.tracks[0].gain).toBe(0);
    expect(s.tracks[0].notes.length).toBeGreaterThan(0);
  });
});

describe('Bin2PNG', () => {
  it('puts three bytes in each pixel, row by row', () => {
    const bytes = Uint8Array.from({ length: 13 }, (_, i) => i * 19);
    const art = bin2png(bytes);
    if (art.kind !== 'raster') throw new Error('raster expected');
    expect([art.width, art.height]).toEqual([3, 2]);
    expect(Array.from(art.pixels.subarray(0, 8))).toEqual([0, 19, 38, 255, 57, 76, 95, 255]);
    // The 13th byte alone in the fifth pixel, then padding.
    expect(Array.from(art.pixels.subarray(16, 20))).toEqual([228, 0, 0, 255]);
  });

  it.each([[0, 1, 1], [3, 1, 1], [4, 2, 1], [MB10, 1870, 1870]])('sizes %i bytes as %i by %i', (n, w, h) => {
    const art = bin2png(n === MB10 ? big : new Uint8Array(n));
    expect([art.width, art.height]).toEqual([w, h]);
  });
});

describe('binvis', () => {
  it('lays the file along four stacked Hilbert curves, 256 by 1024', () => {
    // Byte i of a 262,144-byte file lands on curve point i, so a byte's class colour marks its place.
    const n = 256 * 1024;
    const bytes = new Uint8Array(n).fill(0x80);
    bytes[0] = 0; // first point: top left
    bytes[1] = 0x41; // second point: one step down (the first step turns with the curve's order)
    bytes[65535] = 0xff; // end of the first curve: bottom left of the first square
    bytes[65536] = 0; // start of the second curve, just below it
    const art = binvis(bytes);
    if (art.kind !== 'raster') throw new Error('raster expected');
    expect([art.width, art.height]).toEqual([256, 1024]);
    const at = (x: number, y: number) => Array.from(art.pixels.subarray((y * 256 + x) * 4, (y * 256 + x) * 4 + 3));
    expect(at(0, 0)).toEqual([0, 0, 0]);
    expect(at(0, 1)).toEqual([55, 126, 184]);
    expect(at(0, 255)).toEqual([255, 255, 255]);
    expect(at(0, 256)).toEqual([0, 0, 0]);
    expect(at(5, 5)).toEqual([228, 26, 28]);
  });

  it('steps one pixel at a time', () => {
    // One printable byte in a file of zeros shows where its offset lands on the curve.
    const n = 256 * 1024;
    let last: [number, number] | null = null;
    for (const i of [0, 1, 2, 3, 4, 100, 101, 65534, 65535]) {
      const bytes = new Uint8Array(n);
      bytes[i] = 0x41;
      const art = binvis(bytes);
      if (art.kind !== 'raster') throw new Error('raster expected');
      let found: [number, number] = [-1, -1];
      for (let p = 0; p < 256 * 256; p++) if (art.pixels[p * 4 + 2] === 184) found = [p % 256, Math.floor(p / 256)];
      if (last && (i === 1 || i === 2 || i === 3 || i === 4 || i === 101 || i === 65535)) {
        expect(Math.abs(found[0] - last[0]) + Math.abs(found[1] - last[1])).toBe(1);
      }
      last = found;
    }
  });
});

describe('OpenSSH randomart', () => {
  it('reproduces the drunken bishop paper example', () => {
    const fingerprint = 'fc:94:b0:c1:e5:b0:98:7c:58:43:99:76:97:ee:9f:b7'.split(':').map((h) => parseInt(h, 16));
    expect(randomart('MD5', Uint8Array.from(fingerprint), 'RSA', 2048)).toEqual([
      '+---[RSA 2048]----+',
      '|       .=o.  .   |',
      '|     . *+*. o    |',
      '|      =.*..o     |',
      '|       o + ..    |',
      '|        S o.     |',
      '|         o  .    |',
      '|          .  . . |',
      '|              o .|',
      '|               E.|',
      '+------[MD5]------+',
    ]);
  });

  it('names the file type and size in the title', () => {
    const lines = randomart('SHA256', new Uint8Array(32), 'FILE', 83886080);
    expect(lines[0]).toBe('+-[FILE 83886080]-+');
    expect(lines[10]).toBe('+----[SHA256]-----+');
    expect(lines.every((l) => l.length === 19)).toBe(true);
  });
});

describe('raw bytes', () => {
  it('plays each byte as one sample at 8 kHz', () => {
    const s = music('raw', noise(12_345, 3));
    expect(s.audio!.rate).toBe(8000);
    expect(s.audio!.samples.length).toBe(12_345);
    expect(s.tracks).toHaveLength(0);
  });

  it('keeps a constant fill silent', () => {
    for (const fill of [0, 0xff]) {
      const { samples } = music('raw', new Uint8Array(20_000).fill(fill)).audio!;
      let tail = 0;
      for (let i = 10_000; i < samples.length; i++) tail = Math.max(tail, Math.abs(samples[i]));
      expect(tail).toBeLessThan(0.01);
    }
  });

  it('caps a long file at 60 one-second excerpts spread through it', () => {
    const s = music('raw', big);
    expect(s.audio!.samples.length).toBe(60 * 8000);
    const offsets = s.map.map(([, o]) => o);
    expect(offsets[0]).toBe(0);
    expect(offsets[offsets.length - 1]).toBe(MB10);
  });
});
