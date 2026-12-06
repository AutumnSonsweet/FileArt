/**
 * Compare two SVG pictures for locality tests, point by point. Every path is reduced to its
 * absolute vertices, each tagged with the rest of its element (colour, width and so on), so a
 * long line that bends in one place counts only the vertices that moved. Other elements count
 * whole, at their position. An embedded BMP counts pixel by pixel, at its place on the canvas.
 * A full-canvas rect counts at its corners, so a changed background shows as a change everywhere.
 * The result is how many atoms differ and the bounding box of where they are.
 */

export interface SvgDiff {
  changed: number;
  total: number;
  /** Bounding box of the changed atoms: x0, y0, x1, y1. */
  box: [number, number, number, number] | null;
  /** Share of the canvas the box covers, 0..1. */
  area: number;
}

type Atom = [key: string, x: number, y: number];

const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, A: 7, C: 6, S: 4, Q: 4, T: 2, Z: 0 };

/** Absolute vertices of a path: the end point of every command. */
export function vertices(d: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let cmd = '';
  let i = 0;
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const up = cmd.toUpperCase();
    const rel = cmd !== up;
    if (up === 'Z') {
      x = sx;
      y = sy;
      continue;
    }
    const n = ARGS[up];
    if (n === undefined) throw new Error(`path command ${cmd}`);
    const a = tokens.slice(i, i + n).map(Number);
    i += n;
    if (up === 'H') x = rel ? x + a[0] : a[0];
    else if (up === 'V') y = rel ? y + a[0] : a[0];
    else {
      x = rel ? x + a[n - 2] : a[n - 2];
      y = rel ? y + a[n - 1] : a[n - 1];
    }
    x = Math.round(x * 10) / 10;
    y = Math.round(y * 10) / 10;
    out.push([x, y]);
    if (up === 'M') {
      sx = x;
      sy = y;
      // Further pairs after a move are lines.
      cmd = rel ? 'l' : 'L';
    }
  }
  return out;
}

function attr(tag: string, name: string): number | null {
  const m = new RegExp(`\\s${name}="(-?[\\d.]+)"`).exec(tag);
  return m ? Number(m[1]) : null;
}

/** Pixels of a 24-bit bottom-up BMP data URL, top row first. */
function bmp(url: string): { width: number; height: number; px: (x: number, y: number) => string } {
  const bin = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  const v = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const width = v.getInt32(18, true);
  const height = v.getInt32(22, true);
  const offset = v.getUint32(10, true);
  const row = Math.ceil((width * 3) / 4) * 4;
  return {
    width,
    height,
    px: (x, y) => {
      const at = offset + (height - 1 - y) * row + x * 3;
      return `${bin[at + 2]},${bin[at + 1]},${bin[at]}`;
    },
  };
}

export function atoms(svg: string): Atom[] {
  const out: Atom[] = [];
  for (const m of svg.matchAll(/<[a-zA-Z][^>]*>/g)) {
    const tag = m[0];
    const d = /\sd="([^"]*)"/.exec(tag);
    const href = /\shref="(data:image\/bmp;base64,[^"]*)"/.exec(tag);
    if (d) {
      const key = tag.replace(d[0], '');
      for (const [x, y] of vertices(d[1])) out.push([key, x, y]);
    } else if (href) {
      const img = bmp(href[1]);
      const x0 = attr(tag, 'x') ?? 0;
      const y0 = attr(tag, 'y') ?? 0;
      const sx = (attr(tag, 'width') ?? img.width) / img.width;
      const sy = (attr(tag, 'height') ?? img.height) / img.height;
      for (let y = 0; y < img.height; y++) {
        for (let x = 0; x < img.width; x++) out.push([`bmp|${x},${y}|${img.px(x, y)}`, x0 + (x + 0.5) * sx, y0 + (y + 0.5) * sy]);
      }
    } else {
      // Groups, uses and other elements without a place of their own are skipped: what they
      // hold or point to is compared instead.
      const x = attr(tag, 'x') ?? attr(tag, 'cx');
      const y = attr(tag, 'y') ?? attr(tag, 'cy');
      const w = attr(tag, 'width');
      const h = attr(tag, 'height');
      if (x === null && y === null && (w === null || h === null)) continue;
      out.push([tag, x ?? 0, y ?? 0]);
      if (w !== null && h !== null) out.push([tag, (x ?? 0) + w, (y ?? 0) + h]);
    }
  }
  return out;
}

export function svgDiff(a: string, b: string, width: number, height: number): SvgDiff {
  const aa = atoms(a);
  const bb = atoms(b);
  const id = ([k, x, y]: Atom) => `${k}|${x},${y}`;
  const count = new Map<string, number>();
  for (const t of aa) count.set(id(t), (count.get(id(t)) ?? 0) + 1);
  const changed: Atom[] = [];
  for (const t of bb) {
    const n = count.get(id(t)) ?? 0;
    if (n > 0) count.set(id(t), n - 1);
    else changed.push(t);
  }
  for (const t of aa) {
    const n = count.get(id(t)) ?? 0;
    if (n > 0) {
      count.set(id(t), n - 1);
      changed.push(t);
    }
  }
  let box: SvgDiff['box'] = null;
  for (const [, x, y] of changed) {
    box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
  }
  const clip = (v: number, hi: number) => Math.max(0, Math.min(hi, v));
  const area = box ? ((clip(box[2], width) - clip(box[0], width)) * (clip(box[3], height) - clip(box[1], height))) / (width * height) : 0;
  return { changed: changed.length, total: Math.max(aa.length, bb.length), box, area };
}
