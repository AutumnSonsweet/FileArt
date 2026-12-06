import { describe, expect, it } from 'vitest';
import { detectFormat } from '../src/core/format.ts';
import { profileFile } from '../src/core/profile.ts';
import { Rng, hashRange, mix } from '../src/core/rng.ts';
import { dcos, dlog2, dsin } from '../src/core/dmath.ts';
import { members, readZipEntries, zipData } from '../src/core/zip.ts';
import { crc32, inflate } from '../src/render/png.ts';
import { CLASSICS, mandelbrot } from '../src/samples.ts';
import { CASES, poemsZip } from './fixtures.ts';

describe('profile', () => {
  it.each(CASES)('%s: windows tile the file and sections tile the windows', (_, make) => {
    const bytes = make();
    const p = profileFile(bytes);
    expect(p.size).toBe(bytes.length);
    expect(p.histogram.reduce((a, b) => a + b, 0)).toBe(bytes.length);
    let at = 0;
    for (const w of p.windows) {
      expect(w.start).toBe(at);
      expect(w.end).toBeGreaterThan(w.start);
      at = w.end;
      for (const v of [w.density, w.text, w.zero, w.modeShare]) expect(v).toBeGreaterThanOrEqual(0);
      for (const v of [w.density, w.text, w.zero, w.modeShare]) expect(v).toBeLessThanOrEqual(1);
    }
    expect(at).toBe(bytes.length);
    expect(p.windows.length).toBeLessThanOrEqual(256);
    expect(p.sections.length).toBeLessThanOrEqual(24);
    at = 0;
    for (const s of p.sections) {
      expect(s.start).toBe(at);
      at = s.end;
    }
    expect(at).toBe(bytes.length);
  });

  it('reads textures the way a person would', () => {
    const tex = (bytes: Uint8Array) => profileFile(bytes).sections.map((s) => s.texture);
    expect(tex(new Uint8Array(4096))).toEqual(['void']);
    expect(tex(new TextEncoder().encode('hello world, this is plain text.\n'.repeat(100)))).toEqual(['text']);
    const rng = new Rng(1);
    expect(tex(Uint8Array.from({ length: 8192 }, () => rng.int(256)))).toEqual(['dense']);
  });
});

describe('format', () => {
  it('recognizes common signatures', () => {
    const sig = (...b: number[]) => detectFormat(Uint8Array.from([...b, ...new Array(64).fill(0)]), 0, null);
    expect(sig(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a).ext).toBe('png');
    expect(sig(0xff, 0xd8, 0xff).ext).toBe('jpg');
    expect(sig(0x25, 0x50, 0x44, 0x46, 0x2d).ext).toBe('pdf');
    expect(sig(0x7f, 0x45, 0x4c, 0x46).ext).toBe('elf');
    expect(detectFormat(new Uint8Array(0), 0, null).family).toBe('empty');
    expect(profileFile(new TextEncoder().encode('{"a": 1}')).format.ext).toBe('json');
  });
});

describe('zip', () => {
  it('lists the entries of a real archive', () => {
    const entries = readZipEntries(poemsZip())!;
    expect(entries.map((e) => e.name)).toEqual(['静夜思.txt', '春晓.txt', 'readme.md', 'data/empty.bin']);
    expect(entries[3].size).toBe(256);
  });

  it.each(CASES.filter(([name]) => name.includes('zip')))('%s does not throw', (_, make) => {
    expect(() => readZipEntries(make())).not.toThrow();
    expect(() => members(make())?.forEach((m) => zipData(make(), m))).not.toThrow();
  });

  it('reads each member back, stored or deflated', async () => {
    const zip = poemsZip();
    const list = members(zip)!;
    expect(list.map((m) => m.method).every((m) => m === 0 || m === 8)).toBe(true);
    // The CRC of each member as the central directory records it.
    const view = new DataView(zip.buffer, zip.byteOffset);
    const crcs: number[] = [];
    for (let p = zip.length - 22; p >= 0; p--) {
      if (view.getUint32(p, true) !== 0x06054b50) continue;
      let at = view.getUint32(p + 16, true);
      for (let k = 0; k < list.length; k++) {
        crcs.push(view.getUint32(at + 16, true));
        at += 46 + view.getUint16(at + 28, true) + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
      }
      break;
    }
    for (const [k, m] of list.entries()) {
      const data = zipData(zip, m)!;
      const plain = m.method === 0 ? data : await inflate(data, 'deflate-raw');
      expect(plain.length).toBe(m.size);
      expect(crc32(plain) >>> 0).toBe(crcs[k]);
    }
  });
});

describe('determinism helpers', () => {
  it('hash and mix are stable', () => {
    expect(hashRange(Uint8Array.of(1, 2, 3), 0, 3)).toMatchInlineSnapshot(`3151303263`);
    expect(mix(1, 2, 3)).toMatchInlineSnapshot(`637223444`);
    expect(new Rng(42).next()).toMatchInlineSnapshot(`1097915203`);
  });

  it('deterministic math stays within its documented 1e-7', () => {
    for (let x = -20; x <= 20; x += 0.37) {
      expect(dsin(x)).toBeCloseTo(Math.sin(x), 6);
      expect(dcos(x)).toBeCloseTo(Math.cos(x), 6);
    }
    for (const x of [0.001, 0.5, 1, 3, 1000, 1e9]) expect(dlog2(x)).toBeCloseTo(Math.log2(x), 6);
  });
});

describe('classic samples', () => {
  const bytesOf = (id: string) => CLASSICS.find((s) => s.id === id)!.bytes();
  const text = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

  const KINDS: Record<string, string> = { poem: 'txt', dao: 'txt', sonnet: 'txt', hello: 'txt', pi: 'txt', mandelbrot: 'bmp', spacer: 'gif', ode: 'mid', a440: 'wav' };
  it('every classic has an expected format', () => {
    expect(CLASSICS.map((s) => s.id).sort()).toEqual(Object.keys(KINDS).sort());
  });
  it.each(Object.entries(KINDS))('%s is recognised as .%s', (id, ext) => {
    expect(profileFile(bytesOf(id)).format.ext).toBe(ext);
  });

  it('pi has its first ten thousand decimals', () => {
    const lines = new TextDecoder().decode(bytesOf('pi')).trimEnd().split('\n');
    expect(lines[0]).toBe('3.');
    expect(lines.slice(1).every((l) => /^\d{100}$/.test(l))).toBe(true);
    const digits = lines.slice(1).join('');
    expect(digits).toHaveLength(10_000);
    expect(digits.slice(0, 20)).toBe('14159265358979323846');
    expect(digits.slice(990, 1000)).toBe('2164201989');
    expect(digits.slice(-10)).toBe('5256375678');
  });

  it('the GIF is the 43-byte 1 x 1 spacer', () => {
    const b = bytesOf('spacer');
    expect(b.length).toBe(43);
    expect(text(b, 0, 6)).toBe('GIF89a');
    expect([view(b).getUint16(6, true), view(b).getUint16(8, true)]).toEqual([1, 1]);
    expect(b[42]).toBe(0x3b);
  });

  it('the WAV header describes one second of 16-bit mono', () => {
    const b = bytesOf('a440');
    const v = view(b);
    expect([text(b, 0, 4), text(b, 8, 16), text(b, 36, 40)]).toEqual(['RIFF', 'WAVEfmt ', 'data']);
    expect(v.getUint32(4, true)).toBe(b.length - 8);
    expect(v.getUint32(40, true)).toBe(b.length - 44);
    expect([v.getUint16(20, true), v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true)]).toEqual([1, 1, 44100, 16]);
    expect((b.length - 44) / 2).toBe(44100);
    let peak = 0;
    for (let i = 44; i < b.length; i += 2) peak = Math.max(peak, Math.abs(v.getInt16(i, true)));
    expect(peak).toBe(16383);
  });

  it.each([128, 127, 3])('a %i pixel wide BMP pads its rows', (width) => {
    const b = mandelbrot(width, 8);
    const v = view(b);
    const row = Math.ceil((width * 3) / 4) * 4;
    expect(text(b, 0, 2)).toBe('BM');
    expect(v.getUint32(2, true)).toBe(b.length);
    expect(b.length).toBe(54 + row * 8);
    expect([v.getInt32(18, true), v.getInt32(22, true), v.getUint16(28, true)]).toEqual([width, 8, 24]);
    expect(v.getUint32(34, true)).toBe(row * 8);
  });

  it('the MIDI file is one well-formed track of sixteen bars', () => {
    const b = bytesOf('ode');
    const v = view(b);
    expect([text(b, 0, 4), v.getUint32(4), v.getUint16(8), v.getUint16(10), v.getUint16(12)]).toEqual(['MThd', 6, 0, 1, 480]);
    expect(text(b, 14, 18)).toBe('MTrk');
    expect(v.getUint32(18)).toBe(b.length - 22);
    let at = 22;
    let ticks = 0;
    const sounding = new Set<number>();
    let notes = 0;
    while (at < b.length) {
      let delta = 0;
      do delta = (delta << 7) | (b[at] & 0x7f);
      while (b[at++] & 0x80);
      ticks += delta;
      const status = b[at++];
      if (status === 0xff) {
        const type = b[at++];
        const len = b[at++];
        at += len;
        if (type === 0x2f) break;
      } else if ((status & 0xf0) === 0xc0) at += 1;
      else if ((status & 0xf0) === 0x90) {
        expect(sounding.has(b[at])).toBe(false);
        sounding.add(b[at]);
        notes++;
        at += 2;
      } else if ((status & 0xf0) === 0x80) {
        expect(sounding.delete(b[at])).toBe(true);
        at += 2;
      } else throw new Error(`unexpected status ${status.toString(16)} at ${at - 1}`);
    }
    expect(at).toBe(b.length);
    expect(sounding.size).toBe(0);
    expect(notes).toBe(62);
    expect(ticks).toBe(16 * 4 * 480);
  });
});
