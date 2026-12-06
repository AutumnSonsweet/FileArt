/**
 * The weaving draft all three works are made from.
 *
 * A file is read the way a drawloom reads its cards: in order, one pick of weft per stretch of
 * bytes. Each pick lifts some of eight shafts, and which ones comes straight from the bytes:
 * three bits of a byte (those worth 16, 32 and 64) name a shaft. So plain text, whose letters sit
 * close together, lifts the same few shafts again and again; packed data lifts them all in turn; a run of zeros throws no
 * pattern weft at all and leaves plain ground. The picture weaves these picks and the music
 * plays them, one bar per pick.
 *
 * Everything about a pick depends on its own stretch of the file, so one changed byte changes
 * one pick. What holds for the whole cloth (key, palette, threading, tempo) comes from coarse
 * properties of the whole file that a single byte does not move.
 */

import { slices } from '../../core/bytes.ts';
import { dlog2 } from '../../core/dmath.ts';
import { hashRange } from '../../core/rng.ts';
import type { Family, FileProfile, Texture } from '../../core/types.ts';

export const SHAFTS = 8;
/** Picks in the smallest and the largest cloth. The largest plays for about eight minutes. */
export const MIN_PICKS = 8;
export const MAX_PICKS = 152;

export interface Pick {
  /** The stretch of the file this pick reads. */
  start: number;
  end: number;
  texture: Texture;
  /** One bit per shaft the pattern weft floats over; 0 where only plain ground is woven. */
  mask: number;
  /** The shaft the stretch's first byte names: the note the bar leans on. */
  lead: number;
  /** Changes whenever any byte of the stretch changes. */
  hash: number;
}

export interface Draft {
  picks: Pick[];
  size: number;
  family: Family;
  /** Whole-file choices, each an index into a small table of its user. */
  palette: number;
  threading: number;
  mode: number;
  /** Semitones above D. */
  tonic: number;
  bpm: number;
}

const FAMILIES: readonly Family[] = ['empty', 'text', 'archive', 'image', 'audio', 'video', 'document', 'executable', 'data'];
/** Tonics a fourth or a fifth apart keep neighbouring kinds of file in related keys. */
const TONIC: Record<Family, number> = { empty: 0, text: 0, archive: 5, image: 7, audio: 2, video: 9, document: 3, executable: 10, data: 4 };
/** The pace of the loom for each kind of file, in beats a minute. */
const PACE: Record<Family, number> = { empty: 72, text: 84, archive: 92, image: 80, audio: 88, video: 96, document: 80, executable: 76, data: 84 };

/** The shaft a byte lifts. In ASCII these bits tell small letters, capitals, digits and punctuation apart. */
const shaftOf = (byte: number): number => (byte >> 4) & 7;

/** How many picks a file of this size is woven with. */
export function pickCount(size: number): number {
  if (size <= 0) return MIN_PICKS;
  const n = Math.round(4.3 + 9 * dlog2(1 + size / 64));
  return Math.max(MIN_PICKS, Math.min(MAX_PICKS, n));
}

/** How many bytes of a stretch are read for its shafts: sparse cloth shows fewer figures. */
const SAMPLES: Record<Texture, number> = { void: 0, sparse: 2, text: 4, structured: 4, dense: 4 };

export function draft(bytes: Uint8Array, profile: FileProfile): Draft {
  const size = bytes.length;
  const count = pickCount(size);
  const windows = profile.windows;
  let w = 0;
  const picks = slices(size, count).map(([start, end]): Pick => {
    const n = end - start;
    if (n <= 0) return { start, end, texture: 'void', mask: 0, lead: 0, hash: 0 };
    const mid = start + (n >> 1);
    while (w + 1 < windows.length && windows[w].end <= mid) w++;
    let texture = windows.length ? windows[w].texture : 'void';
    let mask = 0;
    if (texture === 'void') {
      // One odd byte in an empty stretch is a knot in plain cloth: it shows.
      let odd = start + 1;
      while (odd < end && bytes[odd] === bytes[start]) odd++;
      if (odd < end) {
        texture = 'sparse';
        mask = 1 << shaftOf(bytes[odd]);
      }
    }
    const samples = Math.min(n, SAMPLES[texture]);
    for (let k = 0; k < samples; k++) mask |= 1 << shaftOf(bytes[start + Math.floor((k * n) / samples)]);
    return { start, end, texture, mask, lead: shaftOf(bytes[start]), hash: hashRange(bytes, start, end, 0x100f) };
  });
  const family = profile.format.family;
  const kind = FAMILIES.indexOf(family);
  // What tells files of one kind apart. The commonest byte does, where one byte clearly leads
  // (the space in prose, zero in a table); in packed data no byte leads and the commonest is an
  // accident that one edit could change, so there the size class stands in.
  const leads = size > 0 && profile.histogram[profile.dominant] * 32 >= size;
  const trait = leads ? profile.dominant : 31 - Math.clz32(size + 1);
  return {
    picks,
    size,
    family,
    palette: (kind + (trait >> 6) + (trait & 1)) % 4,
    // How many different bytes occur, in sixteenths: prose, code and tables differ here.
    threading: (kind + (trait >> 4) + (profile.distinct >> 4)) % 3,
    mode: (kind + (trait >> 5) + (trait >> 1)) % 4,
    tonic: (TONIC[family] + [0, 2, 7, 5][trait & 3]) % 12,
    bpm: PACE[family] + 4 * ((trait >> 2) & 1),
  };
}

/** Whether the pattern weft floats over a shaft in this pick. */
export const lifted = (pick: Pick, shaft: number): boolean => ((pick.mask >> shaft) & 1) === 1;
