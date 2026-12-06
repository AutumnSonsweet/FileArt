/** Inputs for the test suite: edge cases first, then real-looking files. */

import { Rng } from '../src/core/rng.ts';
import { CLASSICS, SAMPLES, noise, oneChange, zeros } from '../src/samples.ts';

const encoder = new TextEncoder();

export function poemsZip(): Uint8Array {
  return SAMPLES.find((s) => s.id === 'zip')!.bytes();
}

function fill(n: number, byte: number): Uint8Array {
  return new Uint8Array(n).fill(byte);
}

function ramp(n: number): Uint8Array {
  return Uint8Array.from({ length: n }, (_, i) => i & 255);
}

/** A table-like binary: repeating 16-byte records with a counter. */
function records(n: number): Uint8Array {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i++) b[i] = i % 16 < 4 ? (i >> 4) & 255 : i % 16 < 8 ? 0 : 0x41 + (i % 7);
  return b;
}

function mixed(): Uint8Array {
  const parts = [encoder.encode('# Notes\n\n床前明月光，疑是地上霜。\nhello world\n'.repeat(40)), new Uint8Array(3000), noise(5000, 7), records(4000)];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** The poems archive with its central directory pointing past the end. */
function brokenZip(): Uint8Array {
  const b = poemsZip().slice();
  const eocd = b.length - 22;
  b[eocd + 16] = 0xff;
  b[eocd + 17] = 0xff;
  return b;
}

function gbkLike(): Uint8Array {
  const rng = new Rng(3);
  return Uint8Array.from({ length: 2000 }, (_, i) => (i % 2 ? 0xa1 + rng.int(90) : 0xb0 + rng.int(40)));
}

export const CASES: ReadonlyArray<readonly [string, () => Uint8Array]> = [
  ['empty', () => new Uint8Array(0)],
  ['one byte', () => Uint8Array.of(0x2a)],
  ['two bytes', () => Uint8Array.of(0, 255)],
  ['fifteen bytes', () => ramp(15)],
  ['0xFF fill', () => fill(4096, 0xff)],
  ['zeros', () => zeros()],
  ['one change', () => oneChange()],
  ['noise', () => noise()],
  ['ramp 64 KB', () => ramp(65536)],
  ['records', () => records(20000)],
  ['utf-8 text', () => encoder.encode('静夜思\n床前明月光，疑是地上霜。\n举头望明月，低头思故乡。\n'.repeat(30))],
  ['ascii text', () => encoder.encode('The quick brown fox jumps over the lazy dog.\n'.repeat(200))],
  ['gbk-like', gbkLike],
  ['mixed', mixed],
  ['poems zip', poemsZip],
  ['truncated zip', () => poemsZip().slice(0, 500)],
  ['broken zip', brokenZip],
  ['noise 300 KB', () => noise(300_000, 11)],
  ...CLASSICS.map((s) => [s.name, () => s.bytes()] as const),
];
