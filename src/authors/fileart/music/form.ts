/**
 * What the styles' forms share: how to read the file's layout under the units of a piece, and
 * how loud a section should be. The forms themselves live with their styles.
 */

import { clamp } from '../../../core/dmath.ts';
import type { Texture } from '../../../core/types.ts';
import { type Slot, TEXTURE_LEVEL } from './compose.ts';

const TEXTURE_ENERGY: Record<Texture, number> = { void: 0.15, sparse: 0.35, text: 0.55, structured: 0.7, dense: 0.9 };

/** How busy the file is under a unit, 0 (empty) to 4 (packed). */
export const level = (slot: Slot): number => TEXTURE_LEVEL[slot.texture];

/** `base`, a step up where the file is busy and a step down where it is empty. */
export function shade(base: number, slot: Slot, lo = 0, hi = 4): number {
  const l = level(slot);
  return clamp(base + (l >= 3 ? 1 : l === 0 ? -1 : 0), lo, hi);
}

/**
 * Energy 0..4 at `pos` (0..1) of a piece that builds to a climax near three quarters and eases
 * off, coloured by what the file is like there.
 */
export function arcEnergy(pos: number, slot: Slot): number {
  const arc = 0.35 + 0.65 * (pos < 0.72 ? pos / 0.72 : 1 - ((pos - 0.72) / 0.28) * 0.45);
  return Math.min(4, Math.floor((0.55 * arc + 0.45 * TEXTURE_ENERGY[slot.texture]) * 5));
}

/** Whether the file moves into another of its sections at unit `i`. */
export const turns = (slots: readonly Slot[], i: number): boolean => i > 0 && i < slots.length && slots[i].span !== slots[i - 1].span;

export interface Span {
  from: number;
  len: number;
  slot: Slot;
}

/** The file's sections as runs of units; a run shorter than `least` joins the one before it. */
export function spans(slots: readonly Slot[], least = 1): Span[] {
  const out: Span[] = [];
  slots.forEach((slot, i) => {
    const last = out[out.length - 1];
    if (last && (slot.span === last.slot.span || last.len < least)) last.len++;
    else out.push({ from: i, len: 1, slot });
  });
  // A short last run joins the one before it too.
  while (out.length > 1 && out[out.length - 1].len < least) out[out.length - 2].len += out.pop()!.len;
  return out;
}

/**
 * The unit nearest `at`, no further than `reach` and inside [lo, hi], at which the file moves
 * into another section; `at` itself when there is none. A form puts its own joints there.
 */
export function snap(slots: readonly Slot[], at: number, reach: number, lo: number, hi: number): number {
  const want = clamp(at, lo, hi);
  for (let d = 0; d <= reach; d++) {
    for (const i of [want - d, want + d]) if (i >= lo && i <= hi && turns(slots, i)) return i;
  }
  return want;
}
