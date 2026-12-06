import { describe, expect, it } from 'vitest';
import { image } from '../src/authors/fileart/image/index.ts';
import { profileFile } from '../src/core/profile.ts';
import { CLASSICS, noise, oneChange, zeros } from '../src/samples.ts';
import { CASES, poemsZip } from './fixtures.ts';
import { atoms, svgDiff, vertices } from './svg-diff.ts';

const W = 1200;
const H = 1500;
const STYLES = image.styles.map((s) => s.id);

function draw(bytes: Uint8Array, style: string): string {
  const art = image.read({ bytes, profile: profileFile(bytes), style });
  if (art.kind !== 'svg') throw new Error(`${style} drew ${art.kind}`);
  return art.svg;
}

function edit(bytes: Uint8Array, at: number, value: number): Uint8Array {
  const out = bytes.slice();
  out[at] = value;
  return out;
}

const text = new TextEncoder().encode('The quick brown fox jumps over the lazy dog. '.repeat(200));
const big = noise(1 << 20, 3);

/** Single-byte edits, all past the first 64 bytes, which add a little jitter to the whole picture. */
const EDITS: ReadonlyArray<readonly [string, Uint8Array, Uint8Array]> = [
  ['zeros', zeros(), oneChange()],
  ...[700, 2048, 3900].map((at) => [`noise at ${at}`, noise(), edit(noise(), at, noise()[at] ^ 0x5a)] as const),
  ...[1000, 4000, 8000].map((at) => [`text at ${at}`, text, edit(text, at, 0x21)] as const),
  ['1 MiB noise', big, edit(big, 600_000, big[600_000] ^ 1)],
];

/**
 * What one changed byte may touch, per style. `area` bounds the box around everything that
 * moved, as a share of the canvas; `side` bounds the box's longer side in pixels; `atoms`
 * bounds how many pieces differ; `seen` is how many of the edits above must show at all.
 */
const LOCAL: Record<string, { unit: string; area: number; side?: number; atoms?: number; seen: number }> = {
  // The ribbons that cross one cell bend there and drift for at most half a ribbon after.
  flow: { unit: 'ribbons through one cell', area: 0.2, seen: 8 },
  // A knoll or dip around one cell: its rings and their tint.
  contour: { unit: 'rings around one cell', area: 0.2, seen: 8 },
  // One stretch of the brush: a few bristles run dry or carry ink, a drop of spatter.
  enso: { unit: 'one stretch of the stroke', area: 0.15, seen: 5 },
  // One tile, or one double tile where four matching tiles were joined.
  bauhaus: { unit: 'one tile', area: 0.1, side: 320, seen: 7 },
  // One Truchet tile; it turns when one bit of its slice flips, so about half the edits show.
  loops: { unit: 'one tile', area: 0.01, side: 100, seen: 4 },
  // One boat on the water; edits inside busy data leave the scene alone.
  woodcut: { unit: 'one boat', area: 0.02, seen: 1 },
  // A few points of one line move; a stray byte raises one needle, traced in the accent colour.
  ridges: { unit: 'a stretch of one line', area: 0.01, side: 260, seen: 8 },
  // One pane changes colour, stripes or shards; a stray byte sets one jewel. A pane at the edge
  // of the arch runs out to the frame, so it is a little larger than one inside.
  glass: { unit: 'one pane', area: 0.04, side: 330, seen: 8 },
  // One chip in the wedge. The mirrors repeat it round the circle, as a kaleidoscope must;
  // the wedge itself is drawn once.
  kaleido: { unit: 'one chip in the wedge', area: 0.03, side: 240, seen: 8 },
  // One stretch of one ring wavers or darkens; in a hard year it may also check from there out
  // to the bark.
  rings: { unit: 'a stretch of one ring, or one crack', area: 0.06, side: 480, seen: 8 },
  // One object on the page.
  memphis: { unit: 'one object', area: 0.04, side: 300, seen: 8 },
  // The stars, figure or cluster of one patch of sky.
  stars: { unit: 'one patch of sky', area: 0.03, side: 260, seen: 8 },
  // One block of the board, or the big chip four joined blocks share.
  circuit: { unit: 'one block', area: 0.1, side: 450, seen: 8 },
  // A few points of one cut edge.
  papercut: { unit: 'a stretch of one cut edge', area: 0.005, side: 60, seen: 8 },
};

describe('svg diff', () => {
  it('reads absolute vertices from relative paths', () => {
    expect(vertices('M10 10l5 0 0 5H0zm2 2h3v-1')).toEqual([
      [10, 10],
      [15, 10],
      [15, 15],
      [0, 15],
      [12, 12],
      [15, 12],
      [15, 11],
    ]);
  });

  it('counts only what moved', () => {
    const a = '<svg><path d="M0 0L10 0L20 0L30 0"/><rect x="5" y="5" width="2" height="2"/></svg>';
    const b = '<svg><path d="M0 0L10 0L20 9L30 0"/><rect x="5" y="5" width="2" height="2"/></svg>';
    const d = svgDiff(a, b, 100, 100);
    expect(d.changed).toBe(2);
    expect(d.box).toEqual([20, 0, 20, 9]);
    expect(svgDiff(a, a, 100, 100).changed).toBe(0);
  });
});

describe.each(STYLES)('image %s', (style) => {
  it('draws a full picture for every kind of input', () => {
    for (const [name, bytes] of CASES.filter(([n]) => !n.startsWith('noise 300'))) {
      const svg = draw(bytes(), style);
      expect(svg, name).toMatch(/^<svg [^>]*viewBox="0 0 1200 1500"/);
      expect(svg.endsWith('</svg>'), name).toBe(true);
      expect(atoms(svg).length, name).toBeGreaterThanOrEqual(12);
      // At least two colours: a two-tone print is still a picture, a blank sheet is not.
      expect(new Set(svg.match(/#[0-9a-f]{6}/g)).size, name).toBeGreaterThanOrEqual(2);
    }
  });

  it('is deterministic', () => {
    for (const bytes of [new Uint8Array(0), noise(), poemsZip()]) expect(draw(bytes, style)).toBe(draw(bytes, style));
  });

  it(`keeps a one-byte edit local (${LOCAL[style].unit})`, () => {
    const limit = LOCAL[style];
    let seen = 0;
    for (const [name, a, b] of EDITS) {
      const d = svgDiff(draw(a, style), draw(b, style), W, H);
      if (d.changed) seen++;
      expect(d.area, name).toBeLessThanOrEqual(limit.area);
      if (limit.side && d.box) expect(Math.max(d.box[2] - d.box[0], d.box[3] - d.box[1]), name).toBeLessThanOrEqual(limit.side);
      if (limit.atoms) expect(d.changed, name).toBeLessThanOrEqual(limit.atoms);
    }
    expect(seen).toBeGreaterThanOrEqual(limit.seen);
  });

  it('gives different files different palettes', () => {
    const grounds = new Set(CLASSICS.map((s) => /<rect width="1200" height="1500" fill="(#[0-9a-f]{6})"/.exec(draw(s.bytes(), style))?.[1]));
    expect(grounds.size).toBeGreaterThanOrEqual(3);
  });

  it('grows with the file', () => {
    const small = atoms(draw(noise(256, 5), style)).length;
    const large = atoms(draw(big, style)).length;
    expect(large).toBeGreaterThan(small * 1.3);
  });

  it('draws 1 MiB quickly and compactly', () => {
    draw(big, style);
    const t0 = performance.now();
    const svg = draw(big, style);
    const ms = performance.now() - t0;
    expect(svg.length).toBeLessThan(1_500_000);
    expect(ms).toBeLessThan(1000);
  });
});
