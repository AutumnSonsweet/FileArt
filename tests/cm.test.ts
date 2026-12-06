import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { build, SECTION, unbuild } from '../src/authors/fileart/text/carrier.ts';
import { compress, decompress } from '../src/core/cm.ts';
import { hashRange } from '../src/core/rng.ts';
import { SAMPLES, noise } from '../src/samples.ts';
import { CASES } from './fixtures.ts';

const text = new TextEncoder().encode('床前明月光，疑是地上霜。举头望明月，低头思故乡。The quick brown fox jumps over the lazy dog. '.repeat(60));

describe('cm', () => {
  it.each(CASES)('round-trips %s', (_, make) => {
    const bytes = make();
    expect(decompress(compress(bytes), bytes.length)).toEqual(bytes);
  });

  it('shrinks text and leaves noise about the same size', () => {
    expect(compress(text).length).toBeLessThan(text.length / 8);
    // Noise costs a percent or two more; the carrier stores such sections as they are.
    const random = noise(8192, 5);
    expect(compress(random).length).toBeLessThan(random.length * 1.03);
  });

  it('pays once for what repeats, however random it looks', () => {
    // Nothing but the match model can see this: 3,000 random bytes, five times over.
    const block = noise(3000, 8);
    const bytes = new Uint8Array(15000);
    for (let i = 0; i < bytes.length; i++) bytes[i] = block[i % block.length];
    const packed = compress(bytes);
    expect(packed.length).toBeLessThan(compress(block).length + 100);
    expect(decompress(packed, bytes.length)).toEqual(bytes);
    // A repeat that breaks off and comes back, and one with a byte changed in every copy.
    const broken = bytes.slice();
    for (let i = 3500; i < broken.length; i += 3000) broken[i] ^= 0x10;
    broken.copyWithin(9000, 100, 2000);
    const again = compress(broken);
    expect(again.length).toBeLessThan(compress(block).length + 250);
    expect(decompress(again, broken.length)).toEqual(broken);
  });

  it('does better than deflate on text, code, numbers and a bitmap', () => {
    for (const id of ['poem', 'dao', 'sonnet', 'hello', 'pi', 'ode', 'mandelbrot']) {
      const bytes = SAMPLES.find((s) => s.id === id)!.bytes();
      expect(compress(bytes).length, id).toBeLessThan(deflateRawSync(bytes, { level: 9 }).length);
    }
  });

  it('gives back some bytes for any code, and never throws', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const junk = noise(seed * 3, seed);
      expect(decompress(junk, 500).length).toBe(500);
    }
    expect(decompress(new Uint8Array(0), 0)).toEqual(new Uint8Array(0));
    expect(compress(new Uint8Array(0)).length).toBe(1);
  });

  it('writes the same bytes every time, on every engine', () => {
    // Text that repeats, then a bag that gives every model something: verse, pixels, digits, noise, the verse again.
    const sample = (id: string) => SAMPLES.find((s) => s.id === id)!.bytes();
    const bag = new Uint8Array([...sample('sonnet'), ...sample('mandelbrot').subarray(0, 3000), ...sample('pi').subarray(0, 1500), ...noise(500, 3), ...sample('sonnet')]);
    const print = (bytes: Uint8Array) => {
      const packed = compress(bytes);
      return [packed.length, hashRange(packed, 0, packed.length)];
    };
    // Integer arithmetic only: these fingerprints hold in any engine. Change them only on purpose.
    expect([print(text), print(bag)]).toMatchInlineSnapshot(`
      [
        [
          102,
          4107159833,
        ],
        [
          1709,
          4186596693,
        ],
      ]
    `);
  });
});

describe('carrier', () => {
  it.each(CASES)('round-trips %s', (_, make) => {
    const bytes = make();
    for (const block of [4, 9, 16]) {
      const { bytes: carrier, cuts, starts } = build(bytes, block, 123);
      // Paragraphs tile the carrier with nothing left over, and every section starts one.
      expect(cuts[0]).toBe(0);
      expect(cuts[cuts.length - 1]).toBe(carrier.length);
      expect(starts.every((s) => cuts.includes(s))).toBe(true);
      // All carry a block, but a section's first, which carries the odd bytes: up to half a block more, plus its head.
      for (let i = 0; i + 1 < cuts.length; i++) {
        const size = cuts[i + 1] - cuts[i];
        if (starts.includes(cuts[i])) expect(size > 0 && size < 1.5 * block + 7).toBe(true);
        else expect(size).toBe(block);
      }
      expect(unbuild(carrier, block, 123)).toEqual(bytes);
    }
  });

  it('spends two bytes on a small file, beyond what it compresses to', () => {
    // The length, then one byte that says how the section is stored.
    const poem = new TextEncoder().encode('床前明月光，疑是地上霜。举头望明月，低头思故乡。');
    expect(build(poem, 16, 1).bytes.length).toBe(1 + 1 + compress(poem).length);
    expect(build(noise(100, 2), 16, 1).bytes.length).toBe(1 + 1 + 100);
    expect(build(new Uint8Array(0), 16, 1).bytes.length).toBe(1);
    // Over 256 bytes the compressed size takes two bytes, and so does the length from 128 up.
    const page = text.slice(0, 600);
    expect(build(page, 16, 1).bytes.length).toBe(2 + 2 + compress(page).length);
    expect(build(noise(600, 2), 16, 1).bytes.length).toBe(2 + 1 + 600);
  });

  it('stores noise as it is, and tries whatever only looks like noise', () => {
    // Noise: one byte a section, and the length.
    expect(build(noise(SECTION, 6), 16, 1).bytes.length).toBe(SECTION + 3 + 1);
    expect(build(noise(4 * SECTION, 6), 16, 1).bytes.length).toBe(4 * SECTION + 3 + 4);
    // An eighth of a section is text, the rest noise: the text is found.
    const mixed = noise(SECTION, 6);
    mixed.set(text.subarray(0, SECTION >> 3), 6000);
    expect(build(mixed, 16, 1).bytes.length).toBeLessThan(SECTION - 1200);
    expect(unbuild(build(mixed, 16, 1).bytes, 16, 1)).toEqual(mixed);
    // Sound: every byte value comes up about as often, but each sample is near the one before, and the wave comes round again.
    const tone = SAMPLES.find((s) => s.id === 'a440')!.bytes();
    const carrier = build(tone, 16, 1).bytes;
    expect(carrier.length).toBeLessThan(tone.length / 3);
    expect(unbuild(carrier, 16, 1)).toEqual(tone);
    // Noise said twice inside a section.
    const twice = noise(SECTION, 9);
    twice.copyWithin(SECTION >> 1, 0, SECTION >> 1);
    expect(build(twice, 16, 1).bytes.length).toBeLessThan(0.55 * SECTION);
  });

  it('round-trips files around every size where the layout changes', () => {
    const long = new Uint8Array(2 * SECTION + 2);
    for (let i = 0; i < long.length; i++) long[i] = text[(i * 7) % text.length];
    for (const n of [1, 2, 3, 127, 128, 255, 256, 257, 258, SECTION - 1, SECTION, SECTION + 1, 2 * SECTION, 2 * SECTION + 1]) {
      for (const bytes of [long.slice(0, n), new Uint8Array(n), noise(n, n)]) {
        for (const block of [4, 11, 50]) {
          const { bytes: carrier, starts } = build(bytes, block, n);
          expect(starts.length).toBe(Math.ceil(n / SECTION));
          expect(unbuild(carrier, block, n)).toEqual(bytes);
        }
      }
    }
  });

  it('reads a section head one way only', () => {
    // After the length comes the byte that says how the first section is stored. Whatever else
    // stands there, the carrier is turned down or reads as some other file.
    for (const n of [1, 2, 100, 256, 257, 5000]) {
      for (const bytes of [noise(n, 3), text.slice(0, n)]) {
        const honest = build(bytes, 16, 5).bytes;
        const lead = n < 128 ? 1 : 2;
        for (let flip = 1; flip < 256; flip++) {
          const forged = honest.slice();
          forged[lead] ^= flip;
          expect(unbuild(forged, 16, 5)).not.toEqual(bytes);
        }
      }
    }
  });

  it('turns down a wrong salt, a missing or an extra paragraph, or a touched byte', () => {
    const bytes = new Uint8Array(3 * SECTION);
    for (let i = 0; i < bytes.length; i++) bytes[i] = text[i % text.length] ^ (i >> 13);
    const { bytes: carrier, starts } = build(bytes, 16, 7);
    expect(starts.length).toBe(3);
    expect(unbuild(carrier, 16, 8)).not.toEqual(bytes);
    expect(unbuild(carrier.subarray(0, carrier.length - 16), 16, 7)).toBeNull();
    expect(unbuild(new Uint8Array([...carrier, ...carrier.subarray(0, 16)]), 16, 7)).toBeNull();
    // A changed byte never passes for the file. (A section's very last byte has a little slack
    // in its low bits, where a change may read as the same file, never as another.)
    for (const at of [0, 1, 2, 3, carrier.length >> 1]) {
      const touched = carrier.slice();
      touched[at] ^= 1;
      expect(unbuild(touched, 16, 7)).not.toEqual(bytes);
    }
  });

  it('never throws on bytes that are not a carrier', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const junk = noise(1 + (seed % 97), seed);
      for (const block of [4, 16]) expect(() => unbuild(junk, block, seed)).not.toThrow();
    }
  });
});
