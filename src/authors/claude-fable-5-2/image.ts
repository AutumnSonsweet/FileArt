/**
 * The cloth of draft.ts, hanging from a rod.
 *
 * It is woven the way overshot coverlets are: a plain ground of undyed thread, and over it a
 * coloured pattern weft that floats across the shafts each pick lifts. The warp is threaded in
 * points from the middle outwards, so whatever the file lifts comes out mirrored, as diamonds
 * and tables. The first pick is at the top. A small file makes a short, coarse band with the
 * rest of the warp left hanging as fringe; a large one fills the length in fine thread.
 *
 * The colour of the pattern weft follows the texture of the file at that point, so a stretch of
 * text, a block of packed data and a run of zeros read as different bands.
 */

import { L } from '../../core/lang.ts';
import { mix } from '../../core/rng.ts';
import type { Artwork, Reader, Texture } from '../../core/types.ts';
import { type Draft, draft, lifted } from './draft.ts';

const W = 600;
const H = 750;
const SCALE = 2;

type Rgb = readonly [number, number, number];
const rgb = (hex: number): Rgb => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

interface Palette {
  wall: Rgb;
  /** Undyed warp and ground weft. */
  ground: Rgb;
  /** A few warp ends at the points of the threading, and the selvedges. */
  stripe: Rgb;
  rod: Rgb;
  weft: Record<Exclude<Texture, 'void'>, Rgb>;
}

/** Colours of plant dyes: indigo, madder, weld, walnut, cochineal. The last cloth has a dark ground. */
const PALETTES: readonly Palette[] = [
  { wall: rgb(0xd3ccbc), ground: rgb(0xefe6d2), stripe: rgb(0x8f9db0), rod: rgb(0x5b4636),
    weft: { sparse: rgb(0x8fa9b8), text: rgb(0x27476e), structured: rgb(0xc4923a), dense: rgb(0xa63d2f) } },
  { wall: rgb(0xd8d2c4), ground: rgb(0xece3cf), stripe: rgb(0xa9a37c), rod: rgb(0x4a3a2c),
    weft: { sparse: rgb(0xb3ab82), text: rgb(0x55683a), structured: rgb(0xb5733a), dense: rgb(0x4a3426) } },
  { wall: rgb(0xcfcdc9), ground: rgb(0xf0e8da), stripe: rgb(0xb79aa2), rod: rgb(0x54423a),
    weft: { sparse: rgb(0xc7aeb4), text: rgb(0x44526c), structured: rgb(0xcf8a58), dense: rgb(0x9c2f4d) } },
  { wall: rgb(0xcbc6b8), ground: rgb(0x22324e), stripe: rgb(0x6f86a3), rod: rgb(0x3d3027),
    weft: { sparse: rgb(0x6884a2), text: rgb(0xe9dfc8), structured: rgb(0xd7a84a), dense: rgb(0xc9583e) } },
];

/** One repeat of each threading, read outwards from the middle of the cloth. */
const THREADINGS: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1],
  [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 6, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1],
  [0, 1, 2, 3, 2, 1, 0, 7, 6, 5, 4, 5, 6, 7],
];

const TOP = 46;
const BOTTOM = 712;
const SPAN = 516;

export function cloth(d: Draft): Artwork {
  const pal = PALETTES[d.palette];
  const plan = THREADINGS[d.threading];
  const px = new Uint8ClampedArray(W * H * 4);
  const put = (x: number, y: number, c: Rgb, k: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const at = (y * W + x) * 4;
    px[at] = c[0] * k;
    px[at + 1] = c[1] * k;
    px[at + 2] = c[2] * k;
    px[at + 3] = 255;
  };

  const picks = d.picks.length;
  // Thread size: coarse for a short cloth, fine for a long one.
  const cell = Math.max(4, Math.min(16, Math.floor((BOTTOM - TOP - 44) / (picks + 2))));
  const end = Math.max(3, Math.min(7, (cell >> 1) + 1));
  const ends = (Math.floor(SPAN / end) - 1) | 1;
  const left = (W - ends * end) >> 1;
  const right = left + ends * end;
  const centre = ends >> 1;
  const tabby = Math.max(1, cell >> 2);

  const shaftOf = (e: number) => plan[Math.abs(e - centre) % plan.length];
  const striped = (e: number) => e < 2 || e >= ends - 2 || (Math.abs(e - centre) % plan.length === 0 && Math.abs(e - centre) > 0);
  // The stripes are dyed lightly: they should mark the points of the pattern, not compete with it.
  const faint: Rgb = [(pal.stripe[0] + pal.ground[0]) / 2, (pal.stripe[1] + pal.ground[1]) / 2, (pal.stripe[2] + pal.ground[2]) / 2];
  const warp = (e: number) => (e < 2 || e >= ends - 2 ? pal.stripe : striped(e) ? faint : pal.ground);
  /** Handspun thread is never quite even: each end and each pick has its own slight tone. */
  const tone = (key: number) => 1 + ((key & 15) - 7.5) / 220;
  const endTone = Array.from({ length: ends }, (_, e) => tone(mix(e, 0xe9d)));

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, pal.wall, 1 - (y / H) * 0.05);

  const woven = (picks + 2) * cell;
  const fell = TOP + woven;
  // A fully woven cloth keeps a short fringe; a short one leaves the rest of its warp hanging.
  const fringe = (e: number) => Math.max(fell + 18, BOTTOM - 22) + (mix(e, 0xf12) % 20);

  // Shadow on the wall, down and to the right.
  for (let e = 0; e < ends; e++) {
    const bottom = fringe(e);
    for (let y = TOP + 6; y < bottom + 5; y++) for (let x = 0; x < end - (y > fell + 5 ? 1 : 0); x++) put(left + e * end + x + 5, y, pal.wall, 0.86);
  }

  // The rod.
  for (let y = TOP - 16; y < TOP - 5; y++) {
    for (let x = left - 24; x < right + 24; x++) put(x, y, pal.rod, y <= TOP - 15 ? 1.3 : y >= TOP - 7 ? 0.72 : 1);
  }
  // The warp turns over the rod.
  for (let e = 0; e < ends; e++) for (let y = TOP - 17; y < TOP; y++) for (let x = 0; x < end - 1; x++) put(left + e * end + x, y, warp(e), endTone[e] * (y < TOP - 5 ? 0.97 : 0.9));

  // Fringe: the warp ends alone.
  for (let e = 0; e < ends; e++) {
    const bottom = fringe(e);
    for (let y = fell; y < bottom; y++) {
      for (let x = 0; x < end - 1; x++) put(left + e * end + x, y, warp(e), endTone[e] * (x === 0 ? 1.04 : x === end - 2 ? 0.86 : 0.97));
    }
  }

  /** One row of plain weave, `rows` pixels high, starting at y. */
  const plain = (y: number, rows: number, parity: number, k: number) => {
    for (let e = 0; e < ends; e++) {
      const over = ((e + parity) & 1) === 0;
      for (let r = 0; r < rows; r++) {
        for (let x = 0; x < end; x++) {
          if (over) put(left + e * end + x, y + r, pal.ground, k * (r === rows - 1 && rows > 1 ? 0.9 : 0.985));
          else put(left + e * end + x, y + r, warp(e), endTone[e] * (x === end - 1 ? 0.88 : 1));
        }
      }
    }
  };

  // Hems of plain weave above the first pick and below the last.
  for (const y0 of [TOP, fell - cell]) {
    const rows = Math.max(1, cell >> 1);
    plain(y0, rows, 0, 1);
    plain(y0 + rows, cell - rows, 1, 0.99);
  }

  d.picks.forEach((p, i) => {
    const y0 = TOP + (i + 1) * cell;
    const k = tone(p.hash);
    // The ground: a plain pick, then (hidden under any pattern weft) a second one.
    plain(y0, tabby, i & 1, k);
    plain(y0 + tabby, cell - tabby, (i + 1) & 1, k);
    if (p.texture === 'void' || !p.mask) return;
    const colour = pal.weft[p.texture];
    const shade = k * [0.93, 1, 1, 1.07][(p.hash >>> 20) & 3];
    const rows = cell - tabby;
    for (let e = 0; e < ends; e++) {
      if (!lifted(p, shaftOf(e))) continue;
      const first = e === 0 || !lifted(p, shaftOf(e - 1));
      const last = e === ends - 1 || !lifted(p, shaftOf(e + 1));
      for (let r = 0; r < rows; r++) {
        const round = rows < 3 ? 1 : r === 0 ? 1.07 : r === rows - 1 ? 0.84 : 1;
        for (let x = 0; x < end; x++) {
          const edge = first && x === 0 ? 0.9 : last && x === end - 1 ? 0.8 : 1;
          put(left + e * end + x, y0 + tabby + r, colour, shade * round * edge);
        }
      }
    }
  });

  return { kind: 'raster', width: W, height: H, scale: SCALE, pixels: px };
}

export const image: Reader<Artwork> = {
  styles: [{ id: 'cloth', name: L('Claude Fable 5.2', 'Claude Fable 5.2') }],
  read: ({ bytes, profile }) => cloth(draft(bytes, profile)),
};
