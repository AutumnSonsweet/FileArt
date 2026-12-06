import { describe, expect, it } from 'vitest';
import { shellCount } from '../src/authors/claude-opus-5-5/image.ts';
import { claudeOpus55 } from '../src/authors/claude-opus-5-5/index.ts';
import { targetSeconds } from '../src/authors/claude-opus-5-5/music.ts';
import { problems } from '../src/authors/claude-opus-5-5/notebook.ts';
import { english } from '../src/authors/claude-opus-5-5/notebook-en.ts';
import { chinese } from '../src/authors/claude-opus-5-5/notebook-zh.ts';
import { profileFile } from '../src/core/profile.ts';
import type { Artwork, Score, TextPiece } from '../src/core/types.ts';
import { plainText } from '../src/render/text.ts';
import { noise, zeros } from '../src/samples.ts';
import { CASES } from './fixtures.ts';

const author = claudeOpus55;
const music = (bytes: Uint8Array) => author.music!.read({ bytes, profile: profileFile(bytes), style: 'passacaglia' });
const svg = (bytes: Uint8Array) => (author.image!.read({ bytes, profile: profileFile(bytes), style: 'diatoms' }) as Extract<Artwork, { kind: 'svg' }>).svg;
const write = (bytes: Uint8Array, style: string): TextPiece => author.text!.read({ bytes, profile: profileFile(bytes), style });
const seconds = (s: Score) => (s.beats * 60) / s.bpm;
const STYLES = ['notebook-zh', 'notebook-en'] as const;

/** `bytes` with one byte changed at `at`. */
function flip(bytes: Uint8Array, at: number): Uint8Array {
  const out = bytes.slice();
  out[at] ^= 0x5a;
  return out;
}

/** Every note as text, with the beat it starts on. */
function notes(s: Score): Array<{ time: number; key: string }> {
  return s.tracks.flatMap((t) => t.notes.map((n) => ({ time: n.time, key: `${t.name.en} ${n.time.toFixed(4)} ${n.dur.toFixed(4)} ${n.pitch} ${n.vel.toFixed(4)}` })));
}

/** Start beats of the notes that one score has and the other lacks. */
function changedBeats(a: Score, b: Score): number[] {
  const left = notes(a);
  const right = notes(b);
  const inA = new Set(left.map((n) => n.key));
  const inB = new Set(right.map((n) => n.key));
  return [...left.filter((n) => !inB.has(n.key)), ...right.filter((n) => !inA.has(n.key))].map((n) => n.time);
}

/** The picture cut into its shells; the first piece is everything before them. */
function shells(picture: string): string[] {
  return picture.split(/(?=<g transform="translate\([^)]*\) rotate\()/);
}

function differing(a: readonly string[], b: readonly string[]): number[] {
  expect(a.length).toBe(b.length);
  return a.flatMap((x, i) => (x === b[i] ? [] : [i]));
}

describe('claude-opus-5.5 music', () => {
  it('one changed byte rewrites one bar and nothing else', () => {
    for (const [base, at] of [[zeros(), 2048], [noise(), 3000], [noise(), 100]] as const) {
      const a = music(base);
      const b = music(flip(base, at));
      expect([b.bpm, b.beats, b.key.en, b.parts.length]).toEqual([a.bpm, a.beats, a.key.en, a.parts.length]);
      const beats = changedBeats(a, b);
      expect(beats.length).toBeGreaterThan(0);
      const bar = Math.floor(Math.min(...beats) / 3);
      for (const t of beats) expect(Math.floor(t / 3)).toBe(bar);
    }
  });

  it('grows with the file and stays under eight minutes', () => {
    const sizes = [0, 1, 16, 600, 4096, 65536, 1 << 20, 10 << 20];
    const lengths = sizes.map((n) => seconds(music(n === 0 ? new Uint8Array(0) : noise(n, 4))));
    for (let i = 1; i < lengths.length; i++) expect(lengths[i]).toBeGreaterThan(lengths[i - 1]);
    expect(lengths[0]).toBeGreaterThan(30);
    expect(lengths.at(-1)!).toBeGreaterThan(420);
    expect(lengths.at(-1)!).toBeLessThan(490);
    expect(targetSeconds(1e12)).toBeLessThanOrEqual(480);
  });

  it('variations follow the length: one per eight slices of the body', () => {
    const count = (n: number) => music(noise(n, 4)).parts.filter((p) => p.label.en.startsWith('Variation')).length;
    expect(count(100)).toBeLessThan(count(100_000));
    expect(count(100_000)).toBeLessThan(count(10 << 20));
  });

  it('composes 10 MB in well under a second', () => {
    const big = noise(10 << 20, 5);
    const t = performance.now();
    music(big);
    expect(performance.now() - t).toBeLessThan(1000);
  });
});

describe('claude-opus-5.5 image', () => {
  it('one changed byte redraws one shell and nothing else', () => {
    for (const [base, at] of [[zeros(), 2048], [noise(), 3000], [noise(), 100]] as const) {
      const a = shells(svg(base));
      const b = shells(svg(flip(base, at)));
      expect(differing(a, b)).toHaveLength(1);
    }
  });

  it('grows richer with the file', () => {
    const sizes = [1, 16, 600, 4096, 65536, 1 << 20, 10 << 20];
    const counts = sizes.map((n) => shells(svg(noise(n, 4))).length - 1);
    expect(counts).toEqual(sizes.map(shellCount));
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]);
    expect(counts.at(-1)!).toBeGreaterThan(80);
    expect(shells(svg(new Uint8Array(0))).length).toBe(1);
  });

  it('draws 10 MB in well under a second', () => {
    const big = noise(10 << 20, 5);
    const t = performance.now();
    const picture = svg(big);
    expect(performance.now() - t).toBeLessThan(1000);
    expect(picture.length).toBeLessThan(600_000);
  });
});

describe('claude-opus-5.5 text', () => {
  it('has sound grammars', () => {
    expect(problems(english)).toEqual([]);
    expect(problems(chinese)).toEqual([]);
  });

  it('offers one Chinese and one English style', () => {
    expect(author.text!.styles.map((s) => [s.id, s.lang])).toEqual([['notebook-zh', 'zh'], ['notebook-en', 'en']]);
  });

  it.each(CASES.filter(([, make]) => make().length <= 100_000))('reads %s back exactly', (_, make) => {
    const bytes = make();
    for (const style of STYLES) {
      const piece = write(bytes, style);
      expect(piece.lang).toBe(style === 'notebook-zh' ? 'zh' : 'en');
      const back = author.text!.decode!(plainText(piece));
      expect(back?.style).toBe(style);
      expect(back && Buffer.from(back.bytes).equals(Buffer.from(bytes))).toBe(true);
    }
  });

  it('reads back a 300 KB piece of noise', () => {
    const bytes = noise(300_000, 11);
    for (const style of STYLES) {
      const back = author.text!.decode!(plainText(write(bytes, style)));
      expect(back && Buffer.from(back.bytes).equals(Buffer.from(bytes))).toBe(true);
    }
  });

  it('survives Windows line ends and loose spacing', () => {
    const bytes = noise(500, 3);
    for (const style of STYLES) {
      const plain = plainText(write(bytes, style)).replace(/\n/g, '\r\n').replace(/([，。 ])/g, '$1 ');
      const back = author.text!.decode!(plain);
      expect(back && Buffer.from(back.bytes).equals(Buffer.from(bytes))).toBe(true);
    }
  });

  it('rejects what it did not write, and edited pieces', () => {
    const decode = author.text!.decode!;
    expect(decode('Hello\n\nworld\n\nagain\n\nend')).toBeNull();
    for (const style of STYLES) {
      const piece = write(noise(200, 8), style);
      expect(decode(plainText({ ...piece, paragraphs: piece.paragraphs.slice(0, -2).concat(piece.paragraphs.slice(-1)) }))).toBeNull();
      expect(decode(plainText({ ...piece, title: `${piece.title}!` }))).toBeNull();
      const p = piece.paragraphs[2];
      const cut = p.length >> 1;
      expect(decode(plainText({ ...piece, paragraphs: piece.paragraphs.with(2, `${p.slice(0, cut)}xyz${p.slice(cut)}`) }))).toBeNull();
    }
  });

  it('one changed byte rewrites one paragraph', () => {
    for (const style of STYLES) {
      for (const [base, at] of [[zeros(), 2048], [noise(), 0], [noise(), 4095]] as const) {
        const a = write(base, style);
        const b = write(flip(base, at), style);
        expect(b.title).toBe(a.title);
        expect(differing(a.paragraphs, b.paragraphs)).toHaveLength(1);
      }
    }
  });

  it('grows with the file', () => {
    for (const style of STYLES) {
      const lengths = [0, 1, 12, 13, 600, 4096, 65536].map((n) => write(noise(n, 2), style).paragraphs.length);
      for (let i = 1; i < lengths.length; i++) expect(lengths[i]).toBeGreaterThanOrEqual(lengths[i - 1]);
      expect(lengths.at(-1)!).toBeGreaterThan(5000);
    }
  });

  it('never quotes the file or names what it is', () => {
    const banned = /file|byte|audio|binary|文件|字节|音频|二进制/i;
    for (const [, make] of CASES.filter(([, m]) => m().length <= 10_000)) {
      const bytes = make();
      const source = new TextDecoder().decode(bytes);
      for (const style of STYLES) {
        const all = plainText(write(bytes, style));
        expect(all).not.toMatch(banned);
        // No run of sixteen characters of the source turns up in the writing.
        const words = source.replace(/\s+/g, ' ');
        for (let i = 0; i + 16 <= words.length; i += 5) {
          const piece = words.slice(i, i + 16);
          if (/[^\s\0]{4}/.test(piece) && !/^(.)\1+$/.test(piece)) expect(all.includes(piece)).toBe(false);
        }
      }
    }
  });
});
