/**
 * How the pictures read a file. A picture lays the file out in reading order across a grid of
 * cells; each cell sees only its own slice of bytes, so a one-byte edit touches one cell.
 * Whole-picture choices (palette, composition) come from what kind of file it is: its format,
 * what most of it is made of, how mixed it is. Those are coarse on purpose, so that an edit, a
 * few inserted bytes or a cut to half almost never move them, and two files of one kind share a
 * colour and a composition. The first 64 bytes add only a little jitter.
 */

import { region, slices } from '../../../core/bytes.ts';
import { clamp, dlog2 } from '../../../core/dmath.ts';
import { hashRange, mix } from '../../../core/rng.ts';
import type { FileProfile, Texture, Window } from '../../../core/types.ts';

export interface Cell {
  index: number;
  start: number;
  end: number;
  texture: Texture;
  /** 0..1 byte variety of the slice. */
  density: number;
  /** Share of text-like bytes in the window under the slice. */
  text: number;
  /** Hash of the slice and its position: differs from cell to cell. */
  hash: number;
  /** Hash of the slice content only: equal slices give equal values. */
  content: number;
  /** Most common byte, and how many bytes differ from it. */
  mode: number;
  odd: number;
}

const TEXTURES: Texture[] = ['void', 'sparse', 'text', 'structured', 'dense'];

/** Kinds of file round a wheel; neighbours are related, and a palette covers a few of them. */
const SLOTS = 24;

/** What kind of file this is, in terms a small change to the file does not move. */
export interface Character {
  /** Place on the wheel of kinds, 0..23: text first, then documents, images, sound, programs, data. */
  slot: number;
  /** Share of the file by texture, and the texture with the largest share. */
  shares: Record<Texture, number>;
  lead: Texture;
  /** How many textures hold a real share of the file: 1 for a plain file, up to 3. */
  parts: number;
  /** Seed from the kind alone: every PNG has the same one. */
  kind: number;
  /** Seed from the kind and what the file is made of: for the large composition. */
  build: number;
  /** Seed that also takes the first 64 bytes: only for small touches. */
  fine: number;
}

/** A line of text this short on average is verse, a list or code rather than prose. */
const SHORT_LINE = 48;

function slotOf(profile: FileProfile, lead: Texture): number {
  const { family, ext } = profile.format;
  switch (family) {
    case 'text': {
      if (ext === 'json') return 2;
      if (ext === 'sh') return 3;
      if (ext === 'html') return 7;
      let digits = 0;
      for (let b = 0x30; b <= 0x39; b++) digits += profile.histogram[b];
      if (digits * 2 > profile.size) return 6;
      const info = profile.textInfo;
      const short = info && info.lines > 0 ? profile.size / info.lines <= SHORT_LINE : false;
      return (info && info.cjk >= 0.3 ? 4 : 0) + (short ? 1 : 0);
    }
    case 'document':
      return ext === 'pdf' ? 8 : 9;
    case 'image':
      return ext === 'jpg' || ext === 'heic' ? 10 : ext === 'png' ? 11 : ext === 'gif' || ext === 'webp' ? 12 : 13;
    case 'video':
      return 14;
    case 'audio':
      return ext === 'mid' ? 17 : ext === 'mp3' || ext === 'ogg' ? 16 : 15;
    case 'archive':
      return 18;
    case 'executable':
      return 19;
    case 'empty':
      return 20;
    case 'data':
      if (ext === 'sqlite') return 21;
      return lead === 'dense' ? 23 : lead === 'void' || lead === 'sparse' ? 20 : 22;
  }
}

export function character(bytes: Uint8Array, profile: FileProfile): Character {
  const shares: Record<Texture, number> = { void: 0, sparse: 0, text: 0, structured: 0, dense: 0 };
  for (const w of profile.windows) shares[w.texture] += (w.end - w.start) / profile.size;
  let lead: Texture = 'void';
  let parts = 0;
  for (const t of TEXTURES) {
    if (shares[t] > shares[lead]) lead = t;
    if (shares[t] >= 0.15) parts++;
  }
  parts = clamp(parts, 1, 3);
  const slot = slotOf(profile, lead);
  const kind = mix(0x4b1d, slot);
  const build = mix(kind, TEXTURES.indexOf(lead), parts);
  return { slot, shares, lead, parts, kind, build, fine: mix(build, hashRange(bytes, 0, Math.min(64, bytes.length))) };
}

/** Which of a style's `count` palettes the file takes: files of one kind share one. */
export function paletteOf(kin: Character, count: number): number {
  return Math.floor((kin.slot * count) / SLOTS);
}

/**
 * Finer marks of a file than its kind, each 0..1. They are taken from the body of the file,
 * which is everything but the fill of its empty stretches, so a run of zeros put into a file
 * leaves them where they were; and each is an average over the whole body, so one changed byte
 * or a few inserted ones move them by next to nothing, while two unrelated files of one kind
 * seldom agree on all of them.
 */
export interface Traits {
  /** How many byte values the body really uses, on a log scale: 0 for one value, 1 for all 256 alike. */
  variety: number;
  /** Mean byte value of the body. */
  tone: number;
  /** Share of the body in the low quarter of byte values: control bytes, spaces, digits, punctuation. */
  low: number;
  /** How unevenly byte variety is spread along the body: 0 when every stretch is like the next. */
  uneven: number;
}

export function traits(profile: FileProfile): Traits {
  const { windows, histogram, size } = profile;
  const body = Float64Array.from(histogram);
  const densities: number[] = [];
  for (const w of windows) {
    if (w.texture === 'void') body[w.mode] -= Math.round(w.modeShare * (w.end - w.start));
    else densities.push(w.density);
  }
  let n = 0;
  let sum = 0;
  let squares = 0;
  let low = 0;
  for (let b = 0; b < 256; b++) {
    n += body[b];
    sum += b * body[b];
    squares += body[b] * body[b];
    if (b < 0x40) low += body[b];
  }
  if (!(n > 0)) return { variety: 0, tone: 0, low: 0, uneven: 0 };
  // By medians, so that the ragged ends of an empty stretch do not count.
  const mid = median(densities);
  const uneven = median(densities.map((d) => Math.abs(d - mid)));
  // A body of a few stray bytes says little: its marks fade out as it shrinks.
  const say = clamp((n * 8) / size, 0, 1);
  return {
    variety: (say * clamp(dlog2((n * n) / squares), 0, 8)) / 8,
    tone: (say * sum) / (255 * n),
    low: (say * low) / n,
    uneven: say * clamp(uneven * 12, 0, 1),
  };
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  return (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
}

/**
 * A trait as a dial for a whole-picture choice. The trait is folded back and forth `turns` times
 * over 0..1, so that files of one kind, whose traits lie close together, still spread over the
 * range; and it is read in sixteenths, so that a small edit almost never moves it and a larger
 * one moves it a step, not to somewhere else.
 */
export function dial(value: number, turns = 1, steps = 16): number {
  const x = value * turns;
  const f = x - 2 * Math.floor(x / 2);
  return Math.round((f <= 1 ? f : 2 - f) * steps) / steps;
}

/** The four traits of a file as dials, each in sixteenths of 0..1. */
export interface Dials {
  v: number;
  t: number;
  l: number;
  u: number;
}

/** A file's dials: variety, tone, low and uneven, each folded as many times as it spreads files best. */
export function dials(profile: FileProfile): Dials {
  const tr = traits(profile);
  return { v: dial(tr.variety, 4), t: dial(tr.tone, 6), l: dial(tr.low, 4), u: dial(tr.uneven, 2) };
}

/** How far the file has grown, 0 at 16 bytes or less to 1 at 1 MiB and beyond. */
export function growth(size: number): number {
  return clamp((dlog2(size + 1) - 4) / 16, 0, 1);
}

export function windowAt(profile: FileProfile, offset: number): Window | undefined {
  const { windows, size } = profile;
  if (!windows.length) return undefined;
  return windows[clamp(Math.floor((offset / size) * windows.length), 0, windows.length - 1)];
}

/**
 * The file cut into `count` slices in reading order. When the file is smaller than the grid,
 * neighbouring cells share a byte, so a tiny file still fills the picture.
 */
export function cells(bytes: Uint8Array, profile: FileProfile, count: number): Cell[] {
  const size = bytes.length;
  return slices(size, count).map(([start, end], index) => {
    if (end <= start && size > 0) {
      start = Math.min(size - 1, Math.floor((index * size) / count));
      end = start + 1;
    }
    if (end <= start) {
      return { index, start, end, texture: 'void', density: 0, text: 0, hash: mix(index, 0x51ed), content: 0, mode: 0, odd: 0 };
    }
    const r = region(bytes, start, end);
    const w = windowAt(profile, (start + end) / 2);
    return {
      index,
      start,
      end,
      texture: w?.texture ?? 'void',
      density: r.density,
      text: w?.text ?? 0,
      hash: mix(r.hash, index),
      content: r.hash,
      mode: r.mode,
      odd: r.odd,
    };
  });
}

/**
 * True for a cell in an empty stretch that holds a stray byte or two: bytes that differ from
 * the fill around them. A cell of one or two bytes can be all stray, so the fill is taken from
 * the window under the cell rather than from the cell itself.
 */
export function stray(c: Cell, profile: FileProfile): boolean {
  const len = c.end - c.start;
  if (c.texture !== 'void' || len <= 0) return false;
  const odd = c.mode === fillOf(c, profile) ? c.odd : len - c.odd;
  return odd > 0 && odd <= 3;
}

/** The byte an empty stretch is filled with, from the window under the cell. */
export function fillOf(c: Cell, profile: FileProfile): number {
  return windowAt(profile, (c.start + c.end) / 2)?.mode ?? c.mode;
}

/** Bits 0..1 from a hash, as a float. */
export function bits(hash: number, shift: number, width: number): number {
  return ((hash >>> shift) & ((1 << width) - 1)) / ((1 << width) - 1);
}
