/**
 * 电路板 / Circuit board: the file as a printed circuit board, read like a page. The board is
 * divided into blocks, one per slice of the file, and each block builds the part its bytes
 * call for: regular binary seats a square chip with pins on every side, text a long chip with
 * two rows of legs, noise-like data a ball-grid chip in a ring of vias, sparse data a few small
 * parts, and an empty stretch a hatched copper pour. Traces leave each block at fixed points on
 * its edges, so neighbouring blocks always meet and the board reads as one circuit; along the
 * bottom they run out to gold contacts. Bigger files pack more, smaller blocks. The kind of file
 * picks the colour of the board and its cut; the file's own marks slide and turn it on the desk,
 * widen its traces and crowd its edges.
 */

import { r1 } from '../../../../core/dmath.ts';
import { mix, unit } from '../../../../core/rng.ts';
import type { FileProfile } from '../../../../core/types.ts';
import { type Pt, open, svgDocument } from '../draw.ts';
import { type Cell, cells, character, dials, growth, stray } from '../reading.ts';
import { H, W } from '../scene.ts';

interface Board {
  desk: string;
  mask: string;
  trace: string;
  pad: string;
  silk: string;
  chip: string;
}

const BOARDS: readonly Board[] = [
  { desk: '#1a1d1a', mask: '#1d5a37', trace: '#4f9e66', pad: '#d8b45a', silk: '#eef0e6', chip: '#1a1a1c' },
  { desk: '#e9e6df', mask: '#122a50', trace: '#c9a24a', pad: '#e2c06a', silk: '#e9edf5', chip: '#0d0f14' },
  { desk: '#d7d3cb', mask: '#141416', trace: '#b87333', pad: '#d9a45a', silk: '#e8e8e8', chip: '#2e2e33' },
  { desk: '#ece8e1', mask: '#4b2a6e', trace: '#7f5bb0', pad: '#d6b25e', silk: '#ffffff', chip: '#18161a' },
  { desk: '#2a2c30', mask: '#ecebe4', trace: '#c9b28a', pad: '#c9864a', silk: '#2a2a2a', chip: '#222226' },
  { desk: '#e6e2da', mask: '#8a1a1a', trace: '#c4503e', pad: '#d0d0d0', silk: '#ffffff', chip: '#1a1a1a' },
  { desk: '#e8e4d8', mask: '#0f5257', trace: '#58b3a8', pad: '#e0c06a', silk: '#f2f5ee', chip: '#141618' },
  { desk: '#23201c', mask: '#c98a1f', trace: '#f0c869', pad: '#f6ecc8', silk: '#2a2118', chip: '#1c1a18' },
  { desk: '#15181d', mask: '#2a6fb3', trace: '#7fb5e6', pad: '#e6e6e6', silk: '#ffffff', chip: '#101114' },
  { desk: '#3a332b', mask: '#b58b56', trace: '#8a5a2b', pad: '#e3dccb', silk: '#3a2a1a', chip: '#1e1b18' },
  { desk: '#ece7e2', mask: '#a02a5e', trace: '#d86a98', pad: '#e3c477', silk: '#ffffff', chip: '#1a1518' },
  { desk: '#e3e1dc', mask: '#59626b', trace: '#9aa6b0', pad: '#e0b45a', silk: '#f4f4f4', chip: '#15171a' },
  { desk: '#ddd8cc', mask: '#27402b', trace: '#6f9a5a', pad: '#cfd3d6', silk: '#e9eddc', chip: '#111312' },
];
/** The board for each kind of file; kinds of one family take the same or a neighbouring one. */
const BOARD_OF = [0, 0, 12, 12, 1, 1, 6, 6, 2, 2, 9, 3, 3, 10, 8, 4, 4, 7, 11, 8, 5, 10, 5, 11];

/**
 * The cut of the board: one that fills the page, a short card, a narrow stick, a board with a
 * corner cut away, a round one, or two boards joined by flat cables.
 */
type Form = 'full' | 'card' | 'stick' | 'notch' | 'round' | 'twin';
const FORM_OF: readonly Form[] = [
  'full', 'card', 'notch', 'stick', 'full', 'card', 'twin', 'notch',
  'full', 'twin', 'round', 'card', 'round', 'stick', 'twin', 'stick',
  'card', 'round', 'notch', 'full', 'card', 'twin', 'stick', 'round',
];

const IN = 34;

type Side = 0 | 1 | 2 | 3; // top, right, bottom, left

export function circuit(bytes: Uint8Array, profile: FileProfile): string {
  const kin = character(bytes, profile);
  const seed = kin.kind;
  const d = dials(profile);
  const bd = BOARDS[BOARD_OF[kin.slot]];
  const form = FORM_OF[kin.slot];
  const g = growth(profile.size);

  // The board's bounds on the desk. The dials slide a small board about; they never change how
  // many blocks it has, so the file keeps its place on the board.
  let BX0 = 70;
  let BY0 = 70;
  let BX1 = W - 70;
  let BY1 = H - 70;
  if (form === 'card') {
    BY0 = Math.round(110 + 400 * d.v);
    BY1 = BY0 + 880;
  } else if (form === 'stick') {
    BX0 = Math.round(90 + 360 * d.l);
    BX1 = BX0 + 660;
  } else if (form === 'round') {
    const mx = Math.round(W / 2 + (d.l - 0.5) * 100);
    const my = Math.round(750 + (d.v - 0.5) * 320);
    BX0 = mx - 520;
    BX1 = mx + 520;
    BY0 = my - 520;
    BY1 = my + 520;
  }
  const round = form === 'round';
  const contacts = !round;
  // Blocks are as large as on a full board of this size of file; a smaller board holds fewer.
  const block = (W - 140 - 2 * IN) / (3 + Math.round(4 * g));
  const gap = form === 'twin' ? 2 * IN + 50 + Math.round(60 * d.v) : 0;
  const foot = contacts ? 40 : 0;
  const cols = Math.max(2, Math.round((BX1 - BX0 - 2 * IN) / block));
  const rows = Math.max(2, Math.round((BY1 - BY0 - 2 * IN - foot - gap) / block));
  const gx0 = BX0 + IN;
  const gy0 = BY0 + IN;
  const cw = (BX1 - BX0 - 2 * IN) / cols;
  const ch = (BY1 - BY0 - 2 * IN - foot - gap) / rows;
  // Two boards: the rows from `split` down belong to the lower one.
  const split = form === 'twin' ? Math.max(2, 2 * Math.round(rows * 0.225)) : rows;
  const rowY = (j: number) => gy0 + j * ch + (j >= split ? gap : 0);
  const tw = Math.max(3, Math.min(cw, ch) / 40) * (0.8 + 0.5 * d.l);

  // Which blocks of the grid the board has: all of them, all but a cut corner, or a round patch.
  const cutCols = form === 'notch' ? Math.max(1, Math.round(cols * 0.4)) : 0;
  const cutRows = form === 'notch' ? Math.max(1, Math.round(rows * 0.3)) : 0;
  const cutLeft = kin.slot % 4 >= 2;
  const mx = (BX0 + BX1) / 2;
  const my = (BY0 + BY1) / 2;
  const has = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= cols || j >= rows) return false;
    if (cutCols && j < cutRows && (cutLeft ? i < cutCols : i >= cols - cutCols)) return false;
    if (round) {
      // The far corner of the block, drawn in a little, must lie on the board.
      const fx = Math.abs(gx0 + (i + 0.5) * cw - mx) + cw * 0.36;
      const fy = Math.abs(gy0 + (j + 0.5) * ch - my) + ch * 0.36;
      return fx * fx + fy * fy < 510 * 510;
    }
    return true;
  };
  const rank = new Int32Array(cols * rows).fill(-1);
  let count = 0;
  for (let k = 0; k < cols * rows; k++) if (has(k % cols, Math.floor(k / cols))) rank[k] = count++;
  const grid = cells(bytes, profile, count);
  const at = (k: number) => grid[rank[k]];

  // Now and then four busy blocks join under one big chip, for a change of scale.
  const owner = new Int32Array(cols * rows).fill(-1);
  for (let j = 0; j + 1 < rows; j += 2) {
    for (let i = 0; i + 1 < cols; i += 2) {
      const k = j * cols + i;
      const four = [k, k + 1, k + cols, k + cols + 1];
      if (cols > 3 && j + 1 !== split && four.every((n) => rank[n] >= 0 && at(n).texture !== 'void' && at(n).texture !== 'sparse') && (at(k).content >>> 20) % 3 === 0) {
        for (const n of four) owner[n] = k;
      }
    }
  }
  const joined = (i: number, j: number) => i >= 0 && j >= 0 && i < cols && j < rows && owner[j * cols + i] >= 0;
  const inside = (i: number, j: number, side: Side) => {
    const [ni, nj] = side === 0 ? [i, j - 1] : side === 1 ? [i + 1, j] : side === 2 ? [i, j + 1] : [i - 1, j];
    return joined(i, j) && joined(ni, nj) && owner[j * cols + i] === owner[nj * cols + ni];
  };

  // Ports: where traces cross each edge between blocks, fixed by the kind of file so both sides agree.
  // Edges round the board carry none, except the bottom, which runs to the contacts. A file of
  // more varied bytes gets busier edges.
  const most = 2 + Math.round(3 * d.v);
  const ports = (i: number, j: number, side: Side): number[] => {
    const vertical = side === 1 || side === 3;
    const [ni, nj] = side === 0 ? [i, j - 1] : side === 1 ? [i + 1, j] : side === 2 ? [i, j + 1] : [i - 1, j];
    const outer = !has(ni, nj) && !(contacts && side === 2 && j === rows - 1);
    if (!has(i, j) || outer || inside(i, j, side)) return [];
    // Name the edge by the block above or to the left of it.
    const key = side === 0 ? mix(seed, 1, i, j - 1) : side === 2 ? mix(seed, 1, i, j) : side === 3 ? mix(seed, 2, i - 1, j) : mix(seed, 2, i, j);
    const n = 2 + (key % most);
    const span = (vertical ? ch : cw) * 0.6;
    const out: number[] = [];
    for (let k = 0; k < n; k++) out.push((vertical ? ch : cw) / 2 - span / 2 + (span * (k + 0.5)) / n);
    return out;
  };

  let traces = '';
  let pads = '';
  let vias = '';
  let silk = '';
  let chips = '';
  let pour = '';
  for (let k = 0; k < cols * rows; k++) {
    if (rank[k] < 0) continue;
    const c = at(k);
    const i = k % cols;
    const j = Math.floor(k / cols);
    const x0 = gx0 + i * cw;
    const y0 = rowY(j);
    let part: Part;
    if (owner[k] >= 0) {
      if (owner[k] !== k) continue;
      // The big chip: the outer ports of all four blocks, gathered side by side.
      const shift = (ps: number[], by: number) => ps.map((p) => p + by);
      const top = [...ports(i, j, 0), ...shift(ports(i + 1, j, 0), cw)];
      const bottom = [...ports(i, j + 1, 2), ...shift(ports(i + 1, j + 1, 2), cw)];
      const left = [...ports(i, j, 3), ...shift(ports(i, j + 1, 3), ch)];
      const right = [...ports(i + 1, j, 1), ...shift(ports(i + 1, j + 1, 1), ch)];
      // Its pins answer to all four slices.
      const four = [k, k + 1, k + cols, k + cols + 1].map(at);
      const big: Cell = { ...c, texture: 'structured', content: mix(...four.map((q) => q.content)), hash: mix(...four.map((q) => q.hash)) };
      part = build(big, x0, y0, 2 * cw, 2 * ch, tw, bd, top, right, bottom, left, false);
    } else part = build(c, x0, y0, cw, ch, tw, bd, ports(i, j, 0), ports(i, j, 1), ports(i, j, 2), ports(i, j, 3), stray(c, profile));
    traces += part.traces;
    pads += part.pads;
    vias += part.vias;
    silk += part.silk;
    chips += part.chips;
    pour += part.pour;
  }

  // Gold contacts along the bottom edge, under the bottom row's ports.
  let fingers = '';
  const fy = BY1 - 40;
  if (contacts) {
    for (let i = 0; i < cols; i++) {
      for (const p of ports(i, rows - 1, 2)) {
        const x = gx0 + i * cw + p;
        fingers += `<rect x="${r1(x - 9)}" y="${fy}" width="18" height="40" rx="3" fill="${bd.pad}"/>`;
        traces += `M${r1(x)} ${r1(rowY(rows - 1) + ch)}V${fy + 4}`;
      }
    }
  }

  // Flat cables between two boards, one under each block of the upper board's last row.
  let cables = '';
  const yA = gy0 + split * ch + IN;
  if (form === 'twin') {
    for (let i = 0; i < cols; i++) {
      const ps = ports(i, split - 1, 2);
      if (!ps.length) continue;
      const xa = gx0 + i * cw + ps[0] - 14;
      const xb = gx0 + i * cw + ps[ps.length - 1] + 14;
      cables += `<rect x="${r1(xa)}" y="${r1(yA - 16)}" width="${r1(xb - xa)}" height="${r1(gap - 2 * IN + 32)}" fill="${bd.chip}"/>`;
      for (const p of ps) traces += `M${r1(gx0 + i * cw + p)} ${r1(yA - IN)}V${r1(yA - IN + gap)}`;
    }
  }

  // The outline of the board, with a key slot between the contacts.
  const slot = BX0 + (BX1 - BX0) * (0.3 + 0.4 * d.t);
  const rect = (x0: number, y0: number, x1: number, y1: number, keyed: boolean) =>
    `M${x0 + 30} ${y0}H${x1 - 30}Q${x1} ${y0} ${x1} ${y0 + 30}V${r1(y1)}` +
    (keyed ? `H${r1(slot + 40)}V${r1(y1 - 22)}H${r1(slot - 40)}V${r1(y1)}` : '') +
    `H${x0}V${y0 + 30}Q${x0} ${y0} ${x0 + 30} ${y0}Z`;
  let outline: string;
  if (round) outline = `M${mx - 520} ${my}A520 520 0 1 0 ${mx + 520} ${my}A520 520 0 1 0 ${mx - 520} ${my}Z`;
  else if (form === 'twin') outline = rect(BX0, BY0, BX1, yA, false) + rect(BX0, yA + gap - 2 * IN, BX1, BY1, true);
  else if (form === 'notch') {
    // The cut corner: the edge steps in round the blocks that are left.
    const sx = cutLeft ? r1(gx0 + cutCols * cw - 20) : r1(gx0 + (cols - cutCols) * cw + 20);
    const sy = r1(gy0 + cutRows * ch - 20);
    const key = `H${r1(slot + 40)}V${BY1 - 22}H${r1(slot - 40)}V${BY1}`;
    outline = cutLeft
      ? `M${sx} ${BY0}H${BX1 - 30}Q${BX1} ${BY0} ${BX1} ${BY0 + 30}V${BY1}${key}H${BX0}V${sy}H${sx}Z`
      : `M${BX0 + 30} ${BY0}H${sx}V${sy}H${BX1}V${BY1}${key}H${BX0}V${BY0 + 30}Q${BX0} ${BY0} ${BX0 + 30} ${BY0}Z`;
  } else outline = rect(BX0, BY0, BX1, BY1, true);

  // Mounting holes and fiducials.
  let holes = '';
  const hole = (hx: number, hy: number) => `<circle cx="${r1(hx)}" cy="${r1(hy)}" r="15" fill="${bd.pad}"/><circle cx="${r1(hx)}" cy="${r1(hy)}" r="9" fill="${bd.desk}"/>`;
  const fid = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="${bd.silk}" stroke-width="1.2" stroke-opacity="0.6"/><circle cx="${x}" cy="${y}" r="4" fill="${bd.pad}"/>`;
  if (round) for (const [qx, qy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) holes += hole(mx + qx * 338, my + qy * 338);
  else {
    const cutX = cutCols ? (cutLeft ? gx0 + cutCols * cw - 20 : gx0 + (cols - cutCols) * cw + 20) : 0;
    holes += hole(cutCols && cutLeft ? cutX + 30 : BX0 + 30, BY0 + 30) + hole(cutCols && !cutLeft ? cutX - 30 : BX1 - 30, BY0 + 30) + hole(BX0 + 30, BY1 - 60) + hole(BX1 - 30, BY1 - 60);
    holes += fid(cutCols && cutLeft ? Math.round(cutX) + 64 : BX0 + 64, BY0 + 18) + fid(BX1 - 64, BY1 - 88);
  }

  // The board lies a little askew on the desk.
  const tilt = (d.t - 0.5) * (form === 'card' || form === 'stick' ? 8 : round ? 30 : 3);
  const defs =
    `<pattern id="hatch" patternUnits="userSpaceOnUse" width="9" height="9" patternTransform="rotate(45)"><rect width="9" height="9" fill="${bd.mask}"/><rect width="3.2" height="9" fill="${bd.trace}"/></pattern>` +
    `<filter id="lift" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="16"/></filter>` +
    `<linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.1"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.12"/></linearGradient>`;
  const body =
    `<rect width="${W}" height="${H}" fill="${bd.desk}"/>` +
    `<g transform="rotate(${r1(tilt)} ${r1(mx)} ${r1(my)})">` +
    `<path d="${outline}" transform="translate(10 18)" fill="#000000" opacity="0.45" filter="url(#lift)"/>` +
    cables +
    `<path d="${outline}" fill="${bd.mask}"/>` +
    pour +
    `<path d="${traces}" fill="none" stroke="${bd.trace}" stroke-width="${r1(tw)}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<g fill="${bd.pad}">${pads}</g>${vias}${chips}` +
    `<g fill="none" stroke="${bd.silk}" stroke-width="1.6" stroke-opacity="0.7">${silk}</g>` +
    fingers + holes +
    `<path d="${outline}" fill="url(#sheen)"/></g>`;
  return svgDocument(defs, body);
}

interface Part {
  traces: string;
  pads: string;
  vias: string;
  silk: string;
  chips: string;
  pour: string;
}

/** Fan a trace from a port on a block's edge to a pin, square to the edge with one 45° jog. */
function route(port: Pt, pin: Pt, side: Side): Pt[] {
  // Work in edge coordinates: a along the edge, b inward.
  const toLocal = ([x, y]: Pt): Pt => (side === 0 ? [x, y] : side === 2 ? [x, -y] : side === 3 ? [y, x] : [y, -x]);
  const toWorld = ([a, b]: Pt): Pt => (side === 0 ? [a, b] : side === 2 ? [a, -b] : side === 3 ? [b, a] : [-b, a]);
  const [pa, pb] = toLocal(port);
  const [qa, qb] = toLocal(pin);
  const d = Math.abs(qa - pa);
  const depth = qb - pb;
  if (depth <= d + 2) return [port, pin];
  const b1 = pb + (depth - d) / 2;
  return [port, toWorld([pa, b1]), toWorld([qa, b1 + d]), pin];
}

function via(x: number, y: number, r: number, bd: Board): string {
  return `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${bd.pad}"/><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.45)}" fill="${bd.desk}"/>`;
}

function build(c: Cell, x0: number, y0: number, cw: number, ch: number, tw: number, bd: Board, top: number[], right: number[], bottom: number[], left: number[], lit: boolean): Part {
  const out: Part = { traces: '', pads: '', vias: '', silk: '', chips: '', pour: '' };
  const h = c.content;
  const s = Math.min(cw, ch);
  // Parts sit a little off the middle of their block, as a layout engineer would place them.
  const cx = x0 + cw / 2 + (unit(mix(h, 31)) - 0.5) * cw * 0.16;
  const cy = y0 + ch / 2 + (unit(mix(h, 32)) - 0.5) * ch * 0.16;
  const vr = Math.max(4, tw * 1.7);
  const portPt = (side: Side, p: number): Pt => (side === 0 ? [x0 + p, y0] : side === 1 ? [x0 + cw, y0 + p] : side === 2 ? [x0 + p, y0 + ch] : [x0, y0 + p]);
  const stub = (side: Side, p: number, len: number) => {
    const [px, py] = portPt(side, p);
    const [ix, iy] = side === 0 ? [0, 1] : side === 1 ? [-1, 0] : side === 2 ? [0, -1] : [1, 0];
    const ex = px + ix * len;
    const ey = py + iy * len;
    out.traces += `M${r1(px)} ${r1(py)}L${r1(ex)} ${r1(ey)}`;
    out.vias += via(ex, ey, vr, bd);
  };
  const all: Array<[Side, number[]]> = [[0, top], [1, right], [2, bottom], [3, left]];
  // Pins along one side of a body, each with its pad; ports on that side fan in to them.
  const pinRow = (side: Side, bx0: number, by0: number, bx1: number, by1: number, count: number, portsHere: number[], len: number) => {
    const pins: Pt[] = [];
    for (let k = 0; k < count; k++) {
      const f = (k + 0.5) / count;
      const [px, py] = side === 0 ? [bx0 + (bx1 - bx0) * f, by0 - len] : side === 2 ? [bx0 + (bx1 - bx0) * f, by1 + len] : side === 3 ? [bx0 - len, by0 + (by1 - by0) * f] : [bx1 + len, by0 + (by1 - by0) * f];
      pins.push([px, py]);
      const vertical = side === 0 || side === 2;
      const pw = vertical ? Math.max(3, ((bx1 - bx0) / count) * 0.5) : len * 1.6;
      const ph = vertical ? len * 1.6 : Math.max(3, ((by1 - by0) / count) * 0.5);
      const mx = vertical ? px : side === 3 ? px + len * 0.2 : px - len * 0.2;
      const my = vertical ? (side === 0 ? py + len * 0.2 : py - len * 0.2) : py;
      out.pads += `<rect x="${r1(mx - pw / 2)}" y="${r1(my - ph / 2)}" width="${r1(pw)}" height="${r1(ph)}"/>`;
    }
    portsHere.forEach((p, k) => {
      const pin = pins[portsHere.length > 1 ? Math.round((k * (count - 1)) / (portsHere.length - 1)) : Math.floor(count / 2)];
      out.traces += `M${open(route(portPt(side, p), pin, side)).slice(1)}`;
    });
  };

  switch (c.texture) {
    case 'void': {
      // A hatched copper pour, stitched with vias, and stubs from the ports.
      const m = s * 0.16;
      out.pour += `<rect x="${r1(x0 + m)}" y="${r1(y0 + m)}" width="${r1(cw - 2 * m)}" height="${r1(ch - 2 * m)}" rx="${r1(m * 0.4)}" fill="url(#hatch)"/>`;
      out.silk += `<rect x="${r1(x0 + m - 5)}" y="${r1(y0 + m - 5)}" width="${r1(cw - 2 * m + 10)}" height="${r1(ch - 2 * m + 10)}" rx="${r1(m * 0.5)}" stroke-dasharray="2 6"/>`;
      for (const [side, ps] of all) for (const p of ps) stub(side, p, m * 0.75);
      if (lit) out.chips += `<rect x="${r1(cx - s * 0.08)}" y="${r1(cy - s * 0.05)}" width="${r1(s * 0.16)}" height="${r1(s * 0.1)}" fill="${bd.chip}"/><rect x="${r1(cx - s * 0.12)}" y="${r1(cy - s * 0.05)}" width="${r1(s * 0.05)}" height="${r1(s * 0.1)}" fill="${bd.pad}"/><rect x="${r1(cx + s * 0.07)}" y="${r1(cy - s * 0.05)}" width="${r1(s * 0.05)}" height="${r1(s * 0.1)}" fill="${bd.pad}"/>`;
      break;
    }
    case 'sparse': {
      // A few small two-pad parts in a row, with stubs out to vias.
      const n = 2 + (h % 3);
      for (let k = 0; k < n; k++) {
        const px = x0 + cw * (0.25 + (0.5 * (k + 0.5)) / n);
        const w = s * 0.07;
        out.pads += `<rect x="${r1(px - w)}" y="${r1(cy - w * 1.6)}" width="${r1(w * 2)}" height="${r1(w * 0.9)}"/><rect x="${r1(px - w)}" y="${r1(cy + w * 0.7)}" width="${r1(w * 2)}" height="${r1(w * 0.9)}"/>`;
        out.chips += `<rect x="${r1(px - w * 0.8)}" y="${r1(cy - w * 0.7)}" width="${r1(w * 1.6)}" height="${r1(w * 1.4)}" fill="${(h >>> (k + 3)) & 1 ? bd.chip : '#c08a4a'}"/>`;
        out.traces += `M${r1(px)} ${r1(cy - w * 1.6)}V${r1(y0 + ch * 0.22)}M${r1(px)} ${r1(cy + w * 1.6)}V${r1(y0 + ch * 0.78)}`;
        out.vias += via(px, y0 + ch * 0.22, vr, bd) + via(px, y0 + ch * 0.78, vr, bd);
      }
      for (const [side, ps] of all) for (const p of ps) stub(side, p, s * 0.12);
      break;
    }
    case 'text': {
      // A long chip with two rows of legs, lying along or across the block.
      const across = (h >>> 3) & 1;
      const long = s * 0.5;
      const short = s * 0.2;
      const bw = across ? long : short;
      const bh = across ? short : long;
      const bx0 = cx - bw / 2;
      const by0 = cy - bh / 2;
      const legs = 4 + (h % 5);
      const len = s * 0.045;
      if (across) {
        pinRow(0, bx0, by0, bx0 + bw, by0 + bh, legs, top, len);
        pinRow(2, bx0, by0, bx0 + bw, by0 + bh, legs, bottom, len);
        for (const p of left) stub(3, p, s * 0.12);
        for (const p of right) stub(1, p, s * 0.12);
      } else {
        pinRow(3, bx0, by0, bx0 + bw, by0 + bh, legs, left, len);
        pinRow(1, bx0, by0, bx0 + bw, by0 + bh, legs, right, len);
        for (const p of top) stub(0, p, s * 0.12);
        for (const p of bottom) stub(2, p, s * 0.12);
      }
      out.chips += `<rect x="${r1(bx0)}" y="${r1(by0)}" width="${r1(bw)}" height="${r1(bh)}" rx="2" fill="${bd.chip}"/><circle cx="${r1(bx0 + s * 0.035)}" cy="${r1(by0 + s * 0.035)}" r="${r1(s * 0.012 + 1)}" fill="#55555a"/>`;
      out.silk += `<rect x="${r1(bx0 - len * 2.6)}" y="${r1(by0 - len * 2.6)}" width="${r1(bw + len * 5.2)}" height="${r1(bh + len * 5.2)}"/>`;
      break;
    }
    case 'structured': {
      // A square chip with pins on all four sides.
      const b = s * (0.24 + 0.18 * unit(mix(h, 35)));
      const bx0 = cx - b / 2;
      const by0 = cy - b / 2;
      const legs = Math.max(5 + (h % 6), ...all.map(([, ps]) => ps.length + 2));
      const len = s * 0.04;
      for (const [side, ps] of all) pinRow(side, bx0, by0, bx0 + b, by0 + b, legs, ps, len);
      out.chips += `<path d="M${r1(bx0 + b * 0.1)} ${r1(by0)}H${r1(bx0 + b)}V${r1(by0 + b)}H${r1(bx0)}V${r1(by0 + b * 0.1)}Z" fill="${bd.chip}"/><circle cx="${r1(bx0 + b * 0.16)}" cy="${r1(by0 + b * 0.16)}" r="${r1(b * 0.04 + 1)}" fill="#55555a"/>`;
      out.silk += `<path d="M${r1(bx0 - len * 3)} ${r1(by0 + b * 0.2)}V${r1(by0 - len * 3)}H${r1(bx0 + b * 0.2)}M${r1(bx0 + b + len * 3)} ${r1(by0 + b * 0.8)}V${r1(by0 + b + len * 3)}H${r1(bx0 + b * 0.8)}"/>`;
      break;
    }
    case 'dense': {
      if ((h >>> 6) % 3 === 0) {
        // A field of vias, drilled where the bits of the slice say.
        const n = 5;
        const pitch = (s * 0.5) / (n - 1);
        let k = 0;
        for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if ((mix(c.hash, 7, k++) & 3) !== 0) out.vias += via(cx - s * 0.25 + a * pitch, cy - s * 0.25 + b * pitch, vr * 0.75, bd);
        for (const [side, ps] of all) {
          for (const p of ps) {
            const [px, py] = portPt(side, p);
            const [qx, qy] = side === 0 ? [px, cy - s * 0.3] : side === 2 ? [px, cy + s * 0.3] : side === 3 ? [cx - s * 0.3, py] : [cx + s * 0.3, py];
            out.traces += `M${r1(px)} ${r1(py)}L${r1(qx)} ${r1(qy)}`;
            out.vias += via(qx, qy, vr * 0.8, bd);
          }
        }
        out.silk += `<rect x="${r1(cx - s * 0.3)}" y="${r1(cy - s * 0.3)}" width="${r1(s * 0.6)}" height="${r1(s * 0.6)}" stroke-dasharray="4 5"/>`;
        break;
      }
      // A ball-grid chip, its size and shape from the slice; the bits of the slice decide which
      // escape vias are drilled round it.
      const b = s * (0.24 + 0.18 * unit(mix(h, 33)));
      const bh = b * (0.7 + 0.3 * unit(mix(h, 34)));
      const wide = (h >>> 9) & 1;
      const bw = wide ? b : bh;
      const bt = wide ? bh : b;
      const bx0 = cx - bw / 2;
      const by0 = cy - bt / 2;
      const ringX = bw * 0.5 + s * 0.08;
      const ringY = bt * 0.5 + s * 0.08;
      const n = 6;
      let k = 0;
      for (let a = 0; a < n; a++) {
        for (const [vx, vy] of [[cx - ringX + (2 * ringX * a) / (n - 1), cy - ringY], [cx - ringX + (2 * ringX * a) / (n - 1), cy + ringY], [cx - ringX, cy - ringY + (2 * ringY * a) / (n - 1)], [cx + ringX, cy - ringY + (2 * ringY * a) / (n - 1)]]) {
          if ((mix(c.hash, k++) & 3) !== 0) out.vias += via(vx, vy, vr * 0.8, bd);
        }
      }
      for (const [side, ps] of all) {
        ps.forEach((p) => {
          const [px, py] = portPt(side, p);
          const [qx, qy] = side === 0 ? [px, cy - ringY] : side === 2 ? [px, cy + ringY] : side === 3 ? [cx - ringX, py] : [cx + ringX, py];
          // Some traces meander to match lengths.
          if ((unit(mix(c.hash, 50, side, Math.round(p))) < 0.35) && (side === 0 || side === 2)) {
            const pts: Pt[] = [[px, py]];
            const y1 = side === 0 ? py + (qy - py) * 0.25 : py - (py - qy) * 0.25;
            const y2 = side === 0 ? py + (qy - py) * 0.75 : py - (py - qy) * 0.75;
            const steps = 5;
            pts.push([px, y1]);
            for (let m = 1; m <= steps; m++) {
              const yy = y1 + ((y2 - y1) * m) / steps;
              pts.push([px + (m % 2 ? 1 : -1) * tw * 2.6, y1 + ((y2 - y1) * (m - 0.5)) / steps], [px + (m % 2 ? 1 : -1) * tw * 2.6, yy], [px, yy]);
            }
            pts.push([qx, qy]);
            out.traces += `M${open(pts).slice(1)}`;
          } else out.traces += `M${r1(px)} ${r1(py)}L${r1(qx)} ${r1(qy)}`;
          out.vias += via(qx, qy, vr * 0.8, bd);
        });
      }
      out.chips += `<rect x="${r1(bx0)}" y="${r1(by0)}" width="${r1(bw)}" height="${r1(bt)}" rx="3" fill="${bd.chip}"/><rect x="${r1(bx0 + bw * 0.22)}" y="${r1(by0 + bt * 0.22)}" width="${r1(bw * 0.56)}" height="${r1(bt * 0.56)}" rx="2" fill="#ffffff" fill-opacity="0.07"/>`;
      out.silk += `<rect x="${r1(bx0 - 6)}" y="${r1(by0 - 6)}" width="${r1(bw + 12)}" height="${r1(bt + 12)}"/>`;
      break;
    }
  }
  return out;
}
