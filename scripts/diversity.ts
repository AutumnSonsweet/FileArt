/**
 * Measures how much the pictures (and, briefly, the articles) depend on the file they are made
 * from. It reads a set of real files from this machine, derives near-copies of some of them
 * (one byte changed, a few bytes inserted, cut to a half and a quarter), draws every picture
 * style for every file, shrinks each picture to a small raster and compares the rasters.
 *
 *   node scripts/diversity.ts [--out dir] [--styles id,id] [--no-text] [--no-sheets]
 *
 * Output, under samples-out/diversity by default:
 *   results.txt      the tables
 *   results.json     the same numbers, and the list of files used
 *   sheet-*.png      one sheet per style: a file of every kind, labelled with its kind
 *   pairs-*.png      one sheet per style: a file beside its near-copies
 *   position-*.png   a run of zeros or of text moved through a random file, every style
 *
 * The files are system and repository files; none is copied or changed. A file that is missing
 * on this machine is skipped, so the set differs a little from machine to machine, and a few are
 * the repository's own documents, so the numbers move a little when those are edited. Pictures
 * are rasterised by the Chromium that Playwright installs; everything after that is plain
 * arithmetic on the pixels, so two runs on one machine and one set of files give the same numbers.
 *
 * The picture readers are imported one by one and the article writer only when it loads, so the
 * script runs while other parts of the code are being changed. Add a new picture author to
 * IMAGE_AUTHORS below.
 */

import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { type Page, chromium } from 'playwright';
import { image as fableImage } from '../src/authors/claude-fable-5-2/image.ts';
import { image as opusImage } from '../src/authors/claude-opus-5-5/image.ts';
import { image as fileartImage } from '../src/authors/fileart/image/index.ts';
import { opensource } from '../src/authors/opensource/index.ts';
import { profileFile } from '../src/core/profile.ts';
import { Rng } from '../src/core/rng.ts';
import type { Artwork, FileProfile, Reader, TextReader, Texture } from '../src/core/types.ts';
import { crc32 } from '../src/render/png.ts';
import { SAMPLES, noise, oneChange, zeros } from '../src/samples.ts';
import { encodePng } from './png.ts';

/* ------------------------------------------------------------------ options */

const args = process.argv.slice(2);
function option(name: string): string | undefined {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}
const OUT = option('--out') ?? 'samples-out/diversity';
const ONLY = option('--styles')?.split(',');
const WITH_TEXT = !args.includes('--no-text');
const WITH_SHEETS = !args.includes('--no-sheets');
mkdirSync(OUT, { recursive: true });

/** Largest file read, so one huge file cannot dominate the run. */
const MAX_BYTES = 4 << 20;

/* ---------------------------------------------------------------- test files */

interface TestFile {
  /** Short unique name used in tables and captions. */
  id: string;
  /** What kind of file it is, as a person would say it: "jpg", "json", "exe". */
  kind: string;
  /** Where it came from, without the directory for anything outside the repository. */
  source: string;
  bytes: Uint8Array;
  profile: FileProfile;
  /** For a derived file: the file it was made from and how. */
  of?: string;
  relation?: Relation;
}

type Relation = 'edit' | 'head' | 'near' | 'insert' | 'half' | 'quarter';
const RELATIONS: readonly Relation[] = ['edit', 'head', 'near', 'insert', 'half', 'quarter'];
const RELATION_NOTE: Record<Relation, string> = {
  edit: '1 byte changed, middle',
  head: '1 byte changed, offset 40',
  near: '1% overwritten in place',
  insert: '16 bytes inserted at 30%',
  half: 'first half',
  quarter: 'first quarter',
};

const utf8 = (text: string) => new TextEncoder().encode(text);

function tryRead(path: string): Uint8Array | null {
  try {
    const s = statSync(path);
    if (!s.isFile() || s.size === 0 || s.size > MAX_BYTES) return null;
    return new Uint8Array(readFileSync(path));
  } catch {
    return null;
  }
}

/** Files directly inside `dir` whose names match, sorted by name; empty when the folder is absent. */
function list(dir: string, test: RegExp, min = 200, max = MAX_BYTES): string[] {
  try {
    return readdirSync(dir)
      .filter((n) => test.test(n))
      .sort()
      .map((n) => join(dir, n))
      .filter((p) => {
        try {
          const s = statSync(p);
          return s.isFile() && s.size >= min && s.size <= max;
        } catch {
          return false;
        }
      });
  } catch {
    return [];
  }
}

/** `n` of the paths spread evenly over their order by size. */
function spread(paths: string[], n: number): string[] {
  const bySize = paths.map((p) => [statSync(p).size, p] as const).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
  if (bySize.length <= n) return bySize.map(([, p]) => p);
  return Array.from({ length: n }, (_, k) => bySize[Math.round((k * (bySize.length - 1)) / (n - 1))][1]);
}

const baseName = (path: string) => path.replace(/\\/g, '/').split('/').pop()!;

/** Markdown with its markup removed, so what is left is running text. */
function plain(markdown: Uint8Array): Uint8Array {
  const text = new TextDecoder().decode(markdown)
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`\n]*`/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^[#>\-*|\s\d.]+/gm, '')
    .replace(/[*_|]/g, '')
    .replace(/\n{3,}/g, '\n\n');
  return utf8(text);
}

const WORDS = ('the of and to in is that it was for on are as with his they at be this from have or one had by word but not what all were we when ' +
  'your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into ' +
  'time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come').split(' ');

/** Running English-like text of `n` bytes. */
function prose(n: number, seed: number): Uint8Array {
  const rng = new Rng(seed);
  let out = '';
  let line = 0;
  while (out.length < n) {
    const w = rng.pick(WORDS);
    out += line === 0 ? w[0].toUpperCase() + w.slice(1) : w;
    line += w.length + 1;
    if (line > 60 + rng.int(20)) {
      out += '.\n';
      line = 0;
    } else out += rng.chance(0.08) ? ', ' : ' ';
  }
  return utf8(out).subarray(0, n);
}

/** A table of made-up orders as CSV. */
function csv(rows: number, seed: number, chinese: boolean): Uint8Array {
  const rng = new Rng(seed);
  const regions = chinese ? ['华东', '华南', '华北', '西南', '东北'] : ['north', 'south', 'east', 'west', 'central'];
  const items = chinese ? ['茶叶', '瓷器', '丝绸', '纸张', '笔墨', '漆器'] : ['tea', 'paper', 'ink', 'silk', 'lacquer', 'glass'];
  const lines = [chinese ? '编号,日期,地区,品名,数量,金额' : 'id,date,region,item,quantity,amount'];
  for (let k = 0; k < rows; k++) {
    const day = `2026-${String(1 + rng.int(12)).padStart(2, '0')}-${String(1 + rng.int(28)).padStart(2, '0')}`;
    lines.push(`${1000 + k},${day},${rng.pick(regions)},${rng.pick(items)},${1 + rng.int(40)},${(rng.float() * 900 + 10).toFixed(2)}`);
  }
  return utf8(`${lines.join('\n')}\n`);
}

/** A ZIP of the given members, deflated, with fixed dates. */
function zip(members: Array<[name: string, data: Uint8Array]>): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of members) {
    const packed = new Uint8Array(deflateRawSync(data, { level: 6 }));
    const nameBytes = utf8(name);
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 8, true);
    lv.setUint32(10, 0x5c210000, true);
    lv.setUint32(14, crc32(data), true);
    lv.setUint32(18, packed.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    const dir = new Uint8Array(46 + nameBytes.length);
    const dv = new DataView(dir.buffer);
    dv.setUint32(0, 0x02014b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 20, true);
    dir.set(local.subarray(6, 30), 8);
    dv.setUint32(42, offset, true);
    dir.set(nameBytes, 46);
    parts.push(local, packed);
    central.push(dir);
    offset += local.length + packed.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, members.length, true);
  ev.setUint16(10, members.length, true);
  ev.setUint32(12, size, true);
  ev.setUint32(16, offset, true);
  return concat([...parts, ...central, end]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** A real SQLite database made with Node's own SQLite, or null where that is not available. */
async function sqlite(rows: number, seed: number): Promise<Uint8Array | null> {
  const path = join(OUT, `tmp-${seed}.sqlite`);
  try {
    const { DatabaseSync } = await import('node:sqlite');
    rmSync(path, { force: true });
    const db = new DatabaseSync(path);
    db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, day TEXT, region TEXT, item TEXT, quantity INTEGER, amount REAL, note TEXT); CREATE INDEX by_day ON orders(day);');
    const insert = db.prepare('INSERT INTO orders (day, region, item, quantity, amount, note) VALUES (?, ?, ?, ?, ?, ?)');
    const rng = new Rng(seed);
    db.exec('BEGIN');
    for (let k = 0; k < rows; k++) {
      const day = `2026-${String(1 + rng.int(12)).padStart(2, '0')}-${String(1 + rng.int(28)).padStart(2, '0')}`;
      insert.run(day, rng.pick(['north', 'south', 'east', 'west']), rng.pick(['tea', 'paper', 'ink', 'silk']), 1 + rng.int(40), rng.float() * 900, new TextDecoder().decode(prose(20 + rng.int(60), seed + k)));
    }
    db.exec('COMMIT');
    db.close();
    return new Uint8Array(readFileSync(path));
  } catch {
    return null;
  } finally {
    rmSync(path, { force: true });
  }
}

const WIN = 'C:/Windows';
const SYS = `${WIN}/System32`;
const OFFICE = 'C:/Program Files/Microsoft Office/root';

async function baseFiles(): Promise<TestFile[]> {
  const out: TestFile[] = [];
  const seen = new Set<string>();
  const contents = new Set<string>();
  const add = (kind: string, source: string, bytes: Uint8Array | null, name?: string): boolean => {
    if (!bytes || !bytes.length) return false;
    // The same bytes under two names would count as two files that happen to agree.
    const content = `${bytes.length}:${crc32(bytes)}`;
    if (contents.has(content)) return false;
    contents.add(content);
    let id = `${kind}:${name ?? baseName(source)}`;
    for (let k = 2; seen.has(id); k++) id = `${kind}:${name ?? baseName(source)} (${k})`;
    seen.add(id);
    out.push({ id, kind, source: /^[A-Za-z]:/.test(source) ? baseName(source) : source, bytes, profile: profileFile(bytes) });
    return true;
  };
  const file = (kind: string, ...paths: string[]) => paths.forEach((p) => add(kind, p, tryRead(p)));
  /** The first `n` of the candidates that exist. */
  const some = (kind: string, n: number, paths: string[]) => {
    let got = 0;
    for (const p of paths) {
      if (got >= n) break;
      if (add(kind, p, tryRead(p))) got++;
    }
  };
  const sample = (kind: string, id: string) => {
    const s = SAMPLES.find((c) => c.id === id);
    if (s) add(kind, `sample ${s.name}`, s.bytes(), s.name);
  };

  // Plain text.
  file('txt-en', 'LICENSE', 'node_modules/typescript/NOTICE.txt');
  sample('txt-en', 'sonnet');
  sample('txt-zh', 'dao');
  for (const p of ['docs/internals.md', 'README.md']) {
    const md = tryRead(p);
    if (md) add('txt-zh', `${p} without markup`, plain(md), `${baseName(p)}.txt`);
  }
  // Markdown, JSON, CSV, source code, HTML.
  // Where there is a choice, files that nobody edits day to day, so two runs see the same set.
  file('md', 'docs/internals.md');
  for (const pkg of ['picomatch', 'magic-string']) add('md', `node_modules/${pkg}/README.md`, tryRead(`node_modules/${pkg}/README.md`), `${pkg} README.md`);
  file('json', 'package.json', 'package-lock.json');
  add('json', 'node_modules/typescript/package.json', tryRead('node_modules/typescript/package.json'), 'typescript package.json');
  add('csv', 'generated orders table', csv(700, 11, false), 'orders.csv');
  add('csv', 'generated orders table, Chinese', csv(120, 12, true), 'orders-zh.csv');
  file('code', 'src/authors/fileart/image/styles/circuit.ts', 'node_modules/playwright-core/lib/vite/htmlReport/report.css', 'node_modules/preact/dist/preact.min.js');
  sample('code', 'hello');
  file('html', 'index.html', 'public/favicon.svg');
  add('html', 'node_modules/playwright-core/lib/vite/traceViewer/index.html', tryRead('node_modules/playwright-core/lib/vite/traceViewer/index.html'), 'traceViewer index.html');
  // Documents.
  some('pdf', 2, [
    `${SYS}/drivers/lenovo/UDC/Data/lenovo_license_agreement.pdf`,
    'C:/Program Files/Lenovo/AIAgent/kd/note/个人云使用介绍.pdf',
    ...list('C:/Program Files/Git/mingw64/share/doc/git-doc', /\.pdf$/i),
  ]);
  some('office', 4, [
    'C:/Program Files/Lenovo/AIAgent/skin/dist/wordTemplate.docx',
    `${OFFICE}/vfs/Windows/SHELLNEW/EXCEL12.XLSX`,
    `${OFFICE}/Templates/2052/OriginResume.Dotx`,
    `${OFFICE}/Office16/1033/PREVIEWTEMPLATE.POTX`,
    `${OFFICE}/Templates/1033/BillingStatement.xltx`,
    `${OFFICE}/Office16/1033/QuickStyles/basicelegant.dotx`,
    `${OFFICE}/Templates/2052/StudentReport.dotx`,
  ]);
  // Pictures.
  const jpgs = [...list(`${WIN}/Web/Screen`, /\.jpe?g$/i), ...list(`${WIN}/Web/4K/Wallpaper/Windows`, /1920x1200\.jpg$/i)];
  spread(jpgs, 3).forEach((p) => file('jpg', p));
  spread([...list(SYS, /\.png$/i, 2000), ...list(`${WIN}/ImmersiveControlPanel/images`, /\.png$/i, 2000)], 2).forEach((p) => file('png', p));
  file('png', 'research/comparisons/same-input-images.png');
  some('gif', 2, [...list(SYS, /\.gif$/i), ...list(`${WIN}/SystemResources/Windows.UI.ControlCenter/Assets/Images`, /\.gif$/i, 200, 1 << 20)]);
  sample('gif', 'spacer');
  some('bmp', 2, [`${SYS}/OEMLOGO.bmp`, ...list(`${SYS}/oobe/info`, /\.bmp$/i), ...list(SYS, /\.bmp$/i)]);
  sample('bmp', 'mandelbrot');
  // Sound.
  some('mp3', 2, list(`${WIN}/ImmersiveControlPanel/SystemSettings/Assets`, /\.mp3$/i));
  spread(list(`${WIN}/Media`, /\.wav$/i, 20000), 3).forEach((p) => file('wav', p));
  sample('midi', 'ode');
  // Archives, programs, databases, fonts.
  some('zip', 1, [`${SYS}/drivers/lenovo/UDC/Data/LibreHardwareMonitor-1.0.23.zip`, ...list('C:/Program Files/nodejs', /\.zip$/i)]);
  const members = list('node_modules/preact/src', /\.js$/).map((p) => [baseName(p), tryRead(p)!] as [string, Uint8Array]);
  if (members.length) add('zip', 'node_modules/preact/src zipped by this script', zip(members), 'preact-src.zip');
  sample('zip', 'zip');
  file('exe', `${SYS}/version.dll`, `${SYS}/cmd.exe`, `${SYS}/kernel32.dll`);
  some('sqlite', 1, ['C:/Program Files/Common Files/microsoft shared/ClickToRun/c2rclient.db']);
  add('sqlite', 'generated with node:sqlite, 200 rows', await sqlite(200, 21), 'orders-200.sqlite');
  add('sqlite', 'generated with node:sqlite, 4000 rows', await sqlite(4000, 22), 'orders-4000.sqlite');
  file('font', `${WIN}/Fonts/marlett.ttf`, `${WIN}/Fonts/arial.ttf`, `${WIN}/Fonts/vgaoem.fon`);
  // Controlled cases.
  const N = 64 << 10;
  add('zeros', 'synthetic', zeros(4096), '4K');
  add('zeros', 'synthetic', zeros(N), '64K');
  add('zeros+1', 'synthetic', oneChange(4096), '4K one byte set');
  add('random', 'synthetic', noise(4096, 31), '4K');
  add('random', 'synthetic', noise(256 << 10, 32), '256K');
  add('text|random', 'synthetic', concat([prose(N >> 1, 33), noise(N >> 1, 34)]), 'half text, half random');
  add('text+zeros', 'synthetic', concat([prose(N * 0.4, 35), zeros(N * 0.2), prose(N * 0.4, 36)]), 'text, zero run in the middle');
  const ramp = new Uint8Array(16 << 10);
  for (let i = 0; i < ramp.length; i++) ramp[i] = i & 255;
  add('ramp', 'synthetic', ramp, '0..255 repeated');
  return out;
}

/** Kinds with one made-up file each, which have no "another file of the same kind". */
const LONE = new Set(['zeros', 'zeros+1', 'random', 'text|random', 'text+zeros', 'ramp', 'midi']);

/** The files whose near-copies are compared: one per kind where a real file of some size exists. */
const ANCHOR_KINDS = ['txt-en', 'json', 'pdf', 'jpg', 'exe', 'sqlite', 'md', 'code', 'office', 'wav'];

function derive(base: TestFile, relation: Relation): TestFile {
  const b = base.bytes;
  const n = b.length;
  let bytes: Uint8Array;
  switch (relation) {
    case 'edit':
      bytes = b.slice();
      bytes[n >> 1] ^= 1;
      break;
    case 'head':
      // Past every format's signature, inside the 64 bytes that seed whole-picture choices.
      bytes = b.slice();
      bytes[40] ^= 1;
      break;
    case 'near': {
      // A stretch from early in the file written over a later stretch: a small same-length edit.
      bytes = b.slice();
      const len = Math.max(8, Math.floor(n / 100));
      bytes.set(b.subarray(Math.floor(n * 0.2), Math.floor(n * 0.2) + len), Math.floor(n * 0.6));
      break;
    }
    case 'insert': {
      const at = Math.floor(n * 0.3);
      bytes = concat([b.subarray(0, at), b.subarray(at - 16, at), b.subarray(at)]);
      break;
    }
    case 'half':
      bytes = b.slice(0, n >> 1);
      break;
    case 'quarter':
      bytes = b.slice(0, n >> 2);
      break;
  }
  return { id: `${base.id}~${relation}`, kind: base.kind, source: `${base.id}, ${RELATION_NOTE[relation]}`, bytes, profile: profileFile(bytes), of: base.id, relation };
}

/** A run of zeros or of text, a fifth of the file, moved through otherwise random bytes. */
function positionFiles(): TestFile[] {
  const N = 96 << 10;
  const run = Math.floor(N * 0.2);
  const base = noise(N, 41);
  const out: TestFile[] = [{ id: 'pos:random', kind: 'position', source: 'synthetic', bytes: base, profile: profileFile(base) }];
  for (const [what, fill] of [['zeros', zeros(run)], ['text', prose(run, 42)]] as const) {
    // The first 2% stays as it is, so the header that seeds whole-picture choices is the same.
    for (const [where, at] of [['start', 0.02], ['middle', 0.4], ['end', 0.78]] as const) {
      const bytes = base.slice();
      bytes.set(fill, Math.floor(N * at));
      out.push({ id: `pos:${what}@${where}`, kind: 'position', source: 'synthetic', bytes, profile: profileFile(bytes) });
    }
  }
  return out;
}

/* ------------------------------------------------------------------- rasters */

/** Tile size on the sheets, and the size features are computed at. */
const TW = 192;
const TH = 240;
const FW = 96;
const FH = 120;

interface Raster {
  w: number;
  h: number;
  /** RGB, three bytes a pixel. */
  rgb: Uint8Array;
}

/** Box-filter resample of `src` (with `channels` bytes a pixel) to RGB at w by h. */
function resample(src: ArrayLike<number>, sw: number, sh: number, channels: number, w: number, h: number): Raster {
  const rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * sh) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * sh) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * sw) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * sw) / w));
      let r = 0;
      let g = 0;
      let b = 0;
      for (let v = y0; v < y1; v++) {
        for (let u = x0; u < x1; u++) {
          const at = (v * sw + u) * channels;
          r += src[at];
          g += src[at + 1];
          b += src[at + 2];
        }
      }
      const n = (y1 - y0) * (x1 - x0);
      const o = (y * w + x) * 3;
      rgb[o] = Math.round(r / n);
      rgb[o + 1] = Math.round(g / n);
      rgb[o + 2] = Math.round(b / n);
    }
  }
  return { w, h, rgb };
}

/** The largest size of the given proportions that fits a tile. */
function fit(width: number, height: number): [number, number] {
  const s = Math.min(TW / width, TH / height);
  return [Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s))];
}

async function rasterSvg(page: Page, svg: string, w: number, h: number): Promise<Raster> {
  const b64 = await page.evaluate(
    async ({ svg, w, h }) => {
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const canvas = document.getElementById('c') as HTMLCanvasElement;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        let s = '';
        for (let i = 0; i < data.length; i += 4) s += String.fromCharCode(data[i], data[i + 1], data[i + 2]);
        return btoa(s);
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    { svg, w, h },
  );
  return { w, h, rgb: new Uint8Array(Buffer.from(b64, 'base64')) };
}

/** The picture at tile size (in its own proportions) and at feature size (stretched). */
async function shrink(page: Page, art: Artwork): Promise<{ tile: Raster; feat: Raster }> {
  const [w, h] = fit(art.width, art.height);
  if (art.kind === 'svg') {
    const tile = await rasterSvg(page, art.svg, w, h);
    return { tile, feat: resample(tile.rgb, w, h, 3, FW, FH) };
  }
  return { tile: resample(art.pixels, art.width, art.height, 4, w, h), feat: resample(art.pixels, art.width, art.height, 4, FW, FH) };
}

/** A tile as a PNG data URL, centred on grey when the picture has other proportions. */
function tileUrl(r: Raster): string {
  const px = new Uint8ClampedArray(TW * TH * 4).fill(255);
  for (let i = 0; i < TW * TH; i++) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 0x80;
  const ox = (TW - r.w) >> 1;
  const oy = (TH - r.h) >> 1;
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.w; x++) {
      const s = (y * r.w + x) * 3;
      const d = ((y + oy) * TW + x + ox) * 4;
      px[d] = r.rgb[s];
      px[d + 1] = r.rgb[s + 1];
      px[d + 2] = r.rgb[s + 2];
    }
  }
  return `data:image/png;base64,${Buffer.from(encodePng(px, TW, TH)).toString('base64')}`;
}

/* ------------------------------------------------------------------ features */

const GX = 8;
const GY = 10;
/** Colour histogram levels per channel; a pixel is shared between the nearest levels. */
const LEVELS = 5;

interface Features {
  /** The feature raster itself, for pixel differences. */
  rgb: Uint8Array;
  /** Soft colour histogram, LEVELS^3 bins summing to 1. */
  hist: Float64Array;
  mean: [number, number, number];
  /** The commonest colour along the border, to 4 bits a channel. */
  ground: number;
  /** Mean luminance and mean edge strength over a GX by GY grid. */
  light: Float64Array;
  edges: Float64Array;
  /** Mean edge strength of the whole picture, 0..1. */
  edge: number;
  /** 64-bit DCT hash of the luminance, as bits. */
  hash: Uint8Array;
}

const COS32: Float64Array[] = Array.from({ length: 8 }, (_, k) => Float64Array.from({ length: 32 }, (_, n) => Math.cos(((2 * n + 1) * k * Math.PI) / 64)));

function features(r: Raster): Features {
  const { rgb } = r;
  const n = FW * FH;
  const lum = new Float64Array(n);
  const hist = new Float64Array(LEVELS ** 3);
  const mean: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const c = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    lum[i] = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
    const lo = [0, 0, 0];
    const f = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      mean[k] += c[k] / n;
      const v = (c[k] / 255) * (LEVELS - 1);
      lo[k] = Math.min(LEVELS - 2, Math.floor(v));
      f[k] = v - lo[k];
    }
    for (let a = 0; a < 8; a++) {
      const w = (a & 1 ? f[0] : 1 - f[0]) * (a & 2 ? f[1] : 1 - f[1]) * (a & 4 ? f[2] : 1 - f[2]);
      hist[((lo[0] + (a & 1)) * LEVELS + lo[1] + ((a >> 1) & 1)) * LEVELS + lo[2] + ((a >> 2) & 1)] += w / n;
    }
  }

  // Border colour: the outer four pixels all round.
  const counts = new Map<number, number>();
  for (let y = 0; y < FH; y++) {
    for (let x = 0; x < FW; x++) {
      if (x >= 4 && x < FW - 4 && y >= 4 && y < FH - 4) continue;
      const i = (y * FW + x) * 3;
      const key = ((rgb[i] >> 4) << 8) | ((rgb[i + 1] >> 4) << 4) | (rgb[i + 2] >> 4);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  let ground = 0;
  let most = -1;
  for (const [key, count] of counts) {
    if (count > most || (count === most && key < ground)) {
      most = count;
      ground = key;
    }
  }

  // Sobel edge strength.
  const mag = new Float64Array(n);
  let edge = 0;
  for (let y = 1; y < FH - 1; y++) {
    for (let x = 1; x < FW - 1; x++) {
      const at = (dx: number, dy: number) => lum[(y + dy) * FW + x + dx];
      const gx = at(1, -1) + 2 * at(1, 0) + at(1, 1) - at(-1, -1) - 2 * at(-1, 0) - at(-1, 1);
      const gy = at(-1, 1) + 2 * at(0, 1) + at(1, 1) - at(-1, -1) - 2 * at(0, -1) - at(1, -1);
      const m = Math.min(1, Math.sqrt(gx * gx + gy * gy) / 2);
      mag[y * FW + x] = m;
      edge += m / n;
    }
  }

  const light = new Float64Array(GX * GY);
  const edges = new Float64Array(GX * GY);
  const cw = FW / GX;
  const ch = FH / GY;
  for (let y = 0; y < FH; y++) {
    for (let x = 0; x < FW; x++) {
      const g = Math.floor(y / ch) * GX + Math.floor(x / cw);
      light[g] += lum[y * FW + x] / (cw * ch);
      edges[g] += mag[y * FW + x] / (cw * ch);
    }
  }

  // DCT hash: luminance at 32 by 32, the 8 by 8 lowest frequencies against their median.
  const small = new Float64Array(32 * 32);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      let s = 0;
      let k = 0;
      for (let v = Math.floor((y * FH) / 32); v < Math.max(Math.floor((y * FH) / 32) + 1, Math.floor(((y + 1) * FH) / 32)); v++) {
        for (let u = Math.floor((x * FW) / 32); u < Math.floor(((x + 1) * FW) / 32); u++) {
          s += lum[v * FW + u];
          k++;
        }
      }
      small[y * 32 + x] = s / k;
    }
  }
  const coef: number[] = [];
  for (let v = 0; v < 8; v++) {
    for (let u = 0; u < 8; u++) {
      let s = 0;
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) s += small[y * 32 + x] * COS32[u][x] * COS32[v][y];
      coef.push(s);
    }
  }
  const sorted = coef.slice(1).sort((a, b) => a - b);
  const median = (sorted[30] + sorted[31]) / 2;
  const hash = Uint8Array.from(coef, (c) => (c > median ? 1 : 0));

  return { rgb, hist, mean, ground, light, edges, edge, hash };
}

/** Pearson correlation; 0 when either side is flat, 1 when both are. */
function correlation(a: Float64Array, b: Float64Array): number {
  const n = a.length;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i] / n;
    mb += b[i] / n;
  }
  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (let i = 0; i < n; i++) {
    sab += (a[i] - ma) * (b[i] - mb);
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
  }
  const flatA = saa / n < 1e-6;
  const flatB = sbb / n < 1e-6;
  if (flatA || flatB) return flatA && flatB ? 1 : 0;
  return sab / Math.sqrt(saa * sbb);
}

interface Distance {
  /** Colour: half the L1 distance of the colour histograms, 0..1. */
  colour: number;
  /**
   * Composition, 0..1: where the light and dark areas and the detail lie, whatever the colours.
   * Half of it compares the luminance grids, each about its own mean and with either sign (so
   * swapping a light palette for a dark one costs nothing), on a scale where LIGHT_FULL counts
   * as wholly different; half is the Bray-Curtis distance of the edge grids, which also grows
   * when one picture is busier than the other.
   */
  structure: number;
  /** Share of the 64 hash bits that differ. */
  hash: number;
  /** The headline distance: the mean of colour and composition. */
  d: number;
  /** Share of pixels that differ visibly (any channel by more than 24 of 255). */
  changed: number;
}

/** Mean difference of two centred luminance grids that counts as a wholly different layout. */
const LIGHT_FULL = 0.2;

function distance(a: Features, b: Features): Distance {
  let colour = 0;
  for (let i = 0; i < a.hist.length; i++) colour += Math.abs(a.hist[i] - b.hist[i]) / 2;
  const cells = GX * GY;
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < cells; i++) {
    ma += a.light[i] / cells;
    mb += b.light[i] / cells;
  }
  let same = 0;
  let flipped = 0;
  let num = 0;
  let den = 0;
  for (let i = 0; i < cells; i++) {
    same += Math.abs(a.light[i] - ma - (b.light[i] - mb)) / cells;
    flipped += Math.abs(a.light[i] - ma + (b.light[i] - mb)) / cells;
    num += Math.abs(a.edges[i] - b.edges[i]);
    den += a.edges[i] + b.edges[i];
  }
  const structure = 0.5 * Math.min(1, Math.min(same, flipped) / LIGHT_FULL) + 0.5 * (den > 1e-9 ? num / den : 0);
  let bits = 0;
  for (let i = 0; i < 64; i++) bits += a.hash[i] ^ b.hash[i];
  let changed = 0;
  for (let i = 0; i < FW * FH; i++) {
    const o = i * 3;
    if (Math.max(Math.abs(a.rgb[o] - b.rgb[o]), Math.abs(a.rgb[o + 1] - b.rgb[o + 1]), Math.abs(a.rgb[o + 2] - b.rgb[o + 2])) > 24) changed++;
  }
  return { colour, structure, hash: bits / 64, d: (colour + structure) / 2, changed: changed / (FW * FH) };
}

/* -------------------------------------------------------------------- stats */

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const x = q * (sorted.length - 1);
  const i = Math.floor(x);
  return sorted[i] + (sorted[Math.min(sorted.length - 1, i + 1)] - sorted[i]) * (x - i);
}

const median = (values: number[]) => quantile(values.slice().sort((a, b) => a - b), 0.5);

function ranks(values: number[]): number[] {
  const order = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(values.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2;
    i = j + 1;
  }
  return out;
}

function spearman(a: number[], b: number[]): number {
  return correlation(Float64Array.from(ranks(a)), Float64Array.from(ranks(b)));
}

/** Number of groups when items are merged while their average distance stays under `limit`. */
function clusters(n: number, dist: (i: number, j: number) => number, limit: number): number {
  let groups: number[][] = Array.from({ length: n }, (_, i) => [i]);
  for (;;) {
    let best = limit;
    let pair: [number, number] | null = null;
    for (let a = 0; a < groups.length; a++) {
      for (let b = a + 1; b < groups.length; b++) {
        let sum = 0;
        for (const i of groups[a]) for (const j of groups[b]) sum += dist(i, j);
        const avg = sum / (groups[a].length * groups[b].length);
        if (avg < best) {
          best = avg;
          pair = [a, b];
        }
      }
    }
    if (!pair) return groups.length;
    groups[pair[0]] = groups[pair[0]].concat(groups[pair[1]]);
    groups = groups.filter((_, k) => k !== pair![1]);
  }
}

/** Share of items whose nearest other item carries the same label. */
function nearestHit(n: number, dist: (i: number, j: number) => number, label: (i: number) => string): number {
  let hits = 0;
  for (let i = 0; i < n; i++) {
    let best = -1;
    for (let j = 0; j < n; j++) if (j !== i && (best < 0 || dist(i, j) < dist(i, best))) best = j;
    if (label(best) === label(i)) hits++;
  }
  return hits / n;
}

function majority(labels: string[]): number {
  const counts = new Map<string, number>();
  for (const l of labels) counts.set(l, (counts.get(l) ?? 0) + 1);
  return Math.max(...counts.values()) / labels.length;
}

/* ------------------------------------------------------- what a profile says */

const TEXTURES: readonly Texture[] = ['void', 'sparse', 'text', 'structured', 'dense'];
const LEVEL: Record<Texture, number> = { void: 0, sparse: 0.25, text: 0.5, structured: 0.75, dense: 1 };

interface Shape {
  /** Share of the file's bytes in each texture. */
  shares: number[];
  dominant: Texture;
  /** The texture level along the file, at 48 places. */
  course: number[];
}

function shapeOf(p: FileProfile): Shape {
  const shares = TEXTURES.map(() => 0);
  for (const w of p.windows) shares[TEXTURES.indexOf(w.texture)] += (w.end - w.start) / p.size;
  let dominant: Texture = 'void';
  TEXTURES.forEach((t, k) => {
    if (shares[k] > shares[TEXTURES.indexOf(dominant)]) dominant = t;
  });
  const course = Array.from({ length: 48 }, (_, k) => {
    const w = p.windows[Math.min(p.windows.length - 1, Math.floor(((k + 0.5) / 48) * p.windows.length))];
    return w ? LEVEL[w.texture] : 0;
  });
  return { shares, dominant, course };
}

/** How differently two files are built: texture shares, and the course of textures along the file. */
function shapeDistance(a: Shape, b: Shape): number {
  let shares = 0;
  for (let k = 0; k < 5; k++) shares += Math.abs(a.shares[k] - b.shares[k]) / 2;
  let course = 0;
  for (let k = 0; k < 48; k++) course += Math.abs(a.course[k] - b.course[k]) / 48;
  return (shares + course) / 2;
}

/* ---------------------------------------------------------------------- run */

const started = performance.now();
const elapsed = () => `${((performance.now() - started) / 1000).toFixed(0)} s`;

const base = await baseFiles();
const anchors = ANCHOR_KINDS.map((kind) => {
  // The middle-sized file of the kind, at least 8 KB, so its near-copies have room to differ.
  const of = base.filter((f) => f.kind === kind && f.bytes.length >= 8192).sort((a, b) => a.bytes.length - b.bytes.length);
  return of[of.length >> 1];
}).filter(Boolean);
const derived = anchors.flatMap((a) => RELATIONS.map((r) => derive(a, r)));
const positions = positionFiles();
const files = [...base, ...derived, ...positions];
const fileIndex = new Map(files.map((f, i) => [f.id, i]));
console.log(`${base.length} files, ${derived.length} near-copies of ${anchors.length} of them, ${positions.length} position files`);

interface StyleRef {
  key: string;
  author: string;
  id: string;
  name: string;
  read(file: TestFile): Artwork;
}

/**
 * The picture readers, imported one by one rather than through src/authors/index.ts, so this
 * script runs whatever state the music and text code is in.
 */
const IMAGE_AUTHORS: ReadonlyArray<[id: string, reader: Reader<Artwork>]> = [
  ['fileart', fileartImage],
  ['opensource', opensource.image!],
  ['claude-opus-5.5', opusImage],
  ['claude-fable-5.2', fableImage],
];

const styles: StyleRef[] = [];
for (const [author, reader] of IMAGE_AUTHORS) {
  for (const s of reader.styles) {
    const key = `${author}-${s.id}`;
    if (ONLY && !ONLY.includes(s.id) && !ONLY.includes(key)) continue;
    await reader.prepare?.(s.id);
    styles.push({ key, author, id: s.id, name: s.name.zh, read: (f) => reader.read({ bytes: f.bytes, profile: f.profile, style: s.id }) });
  }
}

const browser = await chromium.launch();
const pool: Page[] = [];
for (let k = 0; k < 4; k++) {
  const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
  await page.setContent('<canvas id="c"></canvas>');
  pool.push(page);
}

/** features[style][file] and tiles[style][file]. */
const feats: Features[][] = styles.map(() => []);
const tiles: string[][] = styles.map(() => []);
{
  const jobs: Array<[number, number]> = [];
  styles.forEach((_, s) => files.forEach((_, f) => jobs.push([s, f])));
  let next = 0;
  let failed = 0;
  await Promise.all(pool.map(async (page) => {
    for (;;) {
      const job = jobs[next++];
      if (!job) return;
      const [s, f] = job;
      try {
        const { tile, feat } = await shrink(page, styles[s].read(files[f]));
        feats[s][f] = features(feat);
        tiles[s][f] = tileUrl(tile);
      } catch (error) {
        failed++;
        console.error(`${styles[s].key} on ${files[f].id}: ${(error as Error).message}`);
        const blank = { w: FW, h: FH, rgb: new Uint8Array(FW * FH * 3) };
        feats[s][f] = features(blank);
        tiles[s][f] = tileUrl(blank);
      }
      if (next % 400 === 0) console.log(`  ${next}/${jobs.length} pictures, ${elapsed()}`);
    }
  }));
  console.log(`${jobs.length} pictures drawn in ${elapsed()}${failed ? `, ${failed} failed` : ''}`);
}

/* -------------------------------------------------------------- measurements */

const B = base.length;
const shapes = base.map((f) => shapeOf(f.profile));
const families = base.map((f) => f.profile.format.family);
const dominants = shapes.map((s) => s.dominant);

interface Summary {
  p10: number;
  median: number;
  p90: number;
  mean: number;
}
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
function summary(values: number[]): Summary {
  const s = values.slice().sort((a, b) => a - b);
  return { p10: quantile(s, 0.1), median: quantile(s, 0.5), p90: quantile(s, 0.9), mean: mean(values) };
}

interface StyleResult {
  key: string;
  name: string;
  /** Distances between different base files. */
  unrelated: Summary;
  unrelatedColour: number;
  unrelatedStructure: number;
  unrelatedHash: number;
  unrelatedChanged: number;
  /** Median distance, and median share of the picture that changed, by relation. */
  related: Record<Relation | 'kind', { d: number; changed: number; colour: number; structure: number; ratio: number }>;
  /** Groups of pictures at a fixed distance limit: by d, by composition alone, by colour alone. */
  looks: number;
  compositions: number;
  palettes: number;
  grounds: number;
  /** Nearest-neighbour hit rates for the file's family and its dominant texture: by d, and by composition alone. */
  family: number;
  texture: number;
  familyByStructure: number;
  textureByStructure: number;
  /** Rank correlation of picture distance with how differently two files are built, and with size. */
  followsShape: number;
  followsShapeStructure: number;
  followsSize: number;
  /**
   * The moved run. shown: share of the picture that belongs to the run at the start, the middle
   * and the end. centre: where that area lies. located: of all pixels that differ between the
   * three pictures, the share that belongs to one place of the run. repainted: share of the
   * picture that differs from the plain random file's (median of the three).
   */
  position: Record<'zeros' | 'text', { shown: number[]; centre: Array<[x: number, y: number, radius: number]>; located: number; repainted: number }>;
}

/** Pictures closer than this count as one look, one composition, one palette. */
const LOOK_LIMIT = 0.25;
const COMPOSITION_LIMIT = 0.25;
const PALETTE_LIMIT = 0.25;

function changeMask(a: Features, b: Features): Uint8Array {
  const mask = new Uint8Array(FW * FH);
  for (let i = 0; i < FW * FH; i++) {
    const o = i * 3;
    if (Math.max(Math.abs(a.rgb[o] - b.rgb[o]), Math.abs(a.rgb[o + 1] - b.rgb[o + 1]), Math.abs(a.rgb[o + 2] - b.rgb[o + 2])) > 24) mask[i] = 1;
  }
  return mask;
}

function measure(s: number): StyleResult {
  const F = feats[s];
  const cache = new Map<number, Distance>();
  const dist = (i: number, j: number): Distance => {
    const key = i < j ? i * files.length + j : j * files.length + i;
    let d = cache.get(key);
    if (!d) cache.set(key, (d = distance(F[i], F[j])));
    return d;
  };

  const un: Distance[] = [];
  const shapeGap: number[] = [];
  const sizeGap: number[] = [];
  for (let i = 0; i < B; i++) {
    for (let j = i + 1; j < B; j++) {
      un.push(dist(i, j));
      shapeGap.push(shapeDistance(shapes[i], shapes[j]));
      sizeGap.push(Math.abs(Math.log2(base[i].bytes.length) - Math.log2(base[j].bytes.length)));
    }
  }
  const unrelated = summary(un.map((d) => d.d));

  const related = {} as StyleResult['related'];
  const pack = (ds: Distance[]) => {
    const d = median(ds.map((x) => x.d));
    // Against the mean, not the median: where a style has a handful of palettes the distances
    // come in clumps, and the median jumps from one clump to the next when a file changes.
    return { d, changed: median(ds.map((x) => x.changed)), colour: median(ds.map((x) => x.colour)), structure: median(ds.map((x) => x.structure)), ratio: d / unrelated.mean };
  };
  for (const r of RELATIONS) {
    related[r] = pack(derived.filter((f) => f.relation === r).map((f) => dist(fileIndex.get(f.of!)!, fileIndex.get(f.id)!)));
  }
  const sameKind: Distance[] = [];
  for (let i = 0; i < B; i++) {
    for (let j = i + 1; j < B; j++) if (base[i].kind === base[j].kind && !LONE.has(base[i].kind)) sameKind.push(dist(i, j));
  }
  related.kind = pack(sameKind);

  const grounds = new Set(base.map((_, i) => F[i].ground)).size;

  // The moved run. A pixel belongs to one place of the run when the picture with the run there
  // differs from the other two and those two agree; a pixel on which all three disagree changed
  // for some other reason (a new palette, a new layout), wherever the run is.
  const position = {} as StyleResult['position'];
  const origin = F[fileIndex.get('pos:random')!];
  for (const what of ['zeros', 'text'] as const) {
    const at = ['start', 'middle', 'end'].map((where) => F[fileIndex.get(`pos:${what}@${where}`)!]);
    const differ = [changeMask(at[1], at[2]), changeMask(at[0], at[2]), changeMask(at[0], at[1])];
    const own = [0, 1, 2].map((k) => differ[(k + 1) % 3].map((v, i) => v & differ[(k + 2) % 3][i] & (1 - differ[k][i])));
    let any = 0;
    for (let i = 0; i < FW * FH; i++) any += differ[0][i] | differ[1][i] | differ[2][i];
    const count = (m: Uint8Array) => m.reduce((n, v) => n + v, 0);
    const centre = own.map((m): [number, number, number] => {
      let x = 0;
      let y = 0;
      let radius = 0;
      let n = 0;
      for (let i = 0; i < m.length; i++) {
        if (!m[i]) continue;
        const px = ((i % FW) + 0.5) / FW;
        const py = (Math.floor(i / FW) + 0.5) / FH;
        x += px;
        y += py;
        // Distance from the middle of the picture, 1 at the middle of a side.
        radius += 2 * Math.hypot(px - 0.5, (py - 0.5) * (FH / FW));
        n++;
      }
      return n ? [x / n, y / n, radius / n] : [NaN, NaN, NaN];
    });
    position[what] = {
      shown: own.map((m) => count(m) / (FW * FH)),
      centre,
      located: any ? own.reduce((n, m) => n + count(m), 0) / any : NaN,
      repainted: median(at.map((f) => count(changeMask(origin, f)) / (FW * FH))),
    };
  }

  return {
    key: styles[s].key,
    name: styles[s].name,
    unrelated,
    unrelatedColour: mean(un.map((d) => d.colour)),
    unrelatedStructure: mean(un.map((d) => d.structure)),
    unrelatedHash: mean(un.map((d) => d.hash)),
    unrelatedChanged: mean(un.map((d) => d.changed)),
    related,
    looks: clusters(B, (i, j) => dist(i, j).d, LOOK_LIMIT),
    compositions: clusters(B, (i, j) => dist(i, j).structure, COMPOSITION_LIMIT),
    palettes: clusters(B, (i, j) => dist(i, j).colour, PALETTE_LIMIT),
    grounds,
    family: nearestHit(B, (i, j) => dist(i, j).d, (i) => families[i]),
    texture: nearestHit(B, (i, j) => dist(i, j).d, (i) => dominants[i]),
    familyByStructure: nearestHit(B, (i, j) => dist(i, j).structure, (i) => families[i]),
    textureByStructure: nearestHit(B, (i, j) => dist(i, j).structure, (i) => dominants[i]),
    followsShape: spearman(un.map((d) => d.d), shapeGap),
    followsShapeStructure: spearman(un.map((d) => d.structure), shapeGap),
    followsSize: spearman(un.map((d) => d.d), sizeGap),
    position,
  };
}

const results = styles.map((_, s) => measure(s));
console.log(`measured in ${elapsed()}`);

// Yardsticks: how far apart two different styles are on the same file, and what the file's own
// profile would give if it were the picture.
const builtin = styles.map((s, k) => (s.author === 'fileart' ? k : -1)).filter((k) => k >= 0);
const across: Distance[] = [];
for (let i = 0; i < B; i++) {
  for (let k = 0; k < builtin.length; k++) {
    const a = builtin[k];
    const b = builtin[(k + 1) % builtin.length];
    if (a !== b) across.push(distance(feats[a][i], feats[b][i]));
  }
}
const yard = {
  d: mean(across.map((x) => x.d)),
  colour: mean(across.map((x) => x.colour)),
  structure: mean(across.map((x) => x.structure)),
  hash: mean(across.map((x) => x.hash)),
};
const profileFamily = nearestHit(B, (i, j) => shapeDistance(shapes[i], shapes[j]), (i) => families[i]);
const profileTexture = nearestHit(B, (i, j) => shapeDistance(shapes[i], shapes[j]), (i) => dominants[i]);

/* -------------------------------------------------------------------- tables */

const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '  - ');
const pct = (v: number) => (Number.isFinite(v) ? `${Math.round(v * 100)}%` : '-');

function table(head: string[], rows: string[][]): string {
  const width = head.map((h, k) => Math.max(h.length, ...rows.map((r) => r[k].length)));
  const line = (cells: string[]) => cells.map((c, k) => (k === 0 ? c.padEnd(width[k]) : c.padStart(width[k]))).join('  ');
  return [line(head), width.map((w) => '-'.repeat(w)).join('  '), ...rows.map(line)].join('\n');
}

let report = '';
const say = (text = '') => {
  report += `${text}\n`;
};

say('FileArt picture diversity');
say('=========================');
say();
say(`${B} files; ${derived.length} near-copies of ${anchors.length} of them; ${styles.length} picture styles.`);
say(`Pictures are compared at ${FW} by ${FH} pixels. Distance d is the mean of two parts, each 0..1:`);
say('colour (half the L1 distance of colour histograms) and composition (where the light and dark');
say(`areas and the detail lie on a ${GX} by ${GY} grid, whatever the colours). hash is the share of differing`);
say('bits of a 64-bit DCT hash of the luminance; random pictures score 0.50.');
say(`For scale: two different built-in styles on the same file are d ${f2(yard.d)} apart (mean; colour ${f2(yard.colour)},`);
say(`composition ${f2(yard.structure)}, hash ${f2(yard.hash)}).`);
say();
say('Files by kind: ' + [...new Set(base.map((f) => f.kind))].map((k) => `${k} ${base.filter((f) => f.kind === k).length}`).join(', '));
say('Families: ' + [...new Set(families)].map((k) => `${k} ${families.filter((f) => f === k).length}`).join(', '));
say('Dominant texture: ' + TEXTURES.map((t) => `${t} ${dominants.filter((d) => d === t).length}`).join(', '));
say('Near-copies of: ' + anchors.map((a) => a.id).join(', '));
say();

say('1. Different files, one style');
say('   d between unrelated files (10th percentile, median, 90th, mean); the means of its colour and');
say('   composition parts and of the hash; the share of pixels that differ; and how many groups the');
say(`   ${B} pictures fall into when pictures closer than a limit are merged: looks (d < ${LOOK_LIMIT}),`);
say(`   compositions (composition < ${COMPOSITION_LIMIT}), palettes (colour < ${PALETTE_LIMIT}); and distinct border colours.`);
say();
say(table(
  ['style', 'd p10', 'd med', 'd p90', 'd mean', 'colour', 'compos', 'hash', 'pixels', 'looks', 'compositions', 'palettes', 'grounds'],
  results.map((r) => [
    r.key, f2(r.unrelated.p10), f2(r.unrelated.median), f2(r.unrelated.p90), f2(r.unrelated.mean), f2(r.unrelatedColour), f2(r.unrelatedStructure), f2(r.unrelatedHash), pct(r.unrelatedChanged),
    String(r.looks), String(r.compositions), String(r.palettes), String(r.grounds),
  ]),
));
say();

say('2. Similar files, one style');
say('   Median d between a file and its near-copy, as a share of the mean d between unrelated files');
say('   (0% = identical picture, 100% = no closer than a stranger). "kind" is two different files');
say('   of the same kind. In brackets: share of the picture that visibly changed.');
say();
const cols: Array<Relation | 'kind'> = ['edit', 'head', 'near', 'insert', 'half', 'quarter', 'kind'];
say(table(
  ['style', ...cols],
  results.map((r) => [r.key, ...cols.map((c) => `${pct(r.related[c].ratio)} (${pct(r.related[c].changed)})`)]),
));
say();
for (const c of cols) if (c !== 'kind') say(`   ${c}: ${RELATION_NOTE[c]}`);
say();

say('3. Does the picture show the file');
say('   family, texture: how often the most similar picture belongs to a file of the same format');
say('   family / the same dominant texture, by d and (in brackets) by composition alone. Always');
say(`   guessing the commonest would give ${pct(majority(families))} and ${pct(majority(dominants))}; the profile itself gives ${pct(profileFamily)} and ${pct(profileTexture)}.`);
say('   shape: rank correlation between picture distance and how differently two files are built');
say('   (texture shares and their order along the file); in brackets, for composition alone.');
say('   size: the same against the difference in log size.');
say('   zeros, text: a run a fifth of the file long, moved from the start to the middle to the end of');
say('   a random file. shown: the share of the picture that follows the run (differs from the other two');
say('   pictures, which agree there), for each place; a fifth of the file is 20%. located: of all');
say('   pixels that differ between the three pictures, the share that follows the run (100% = moving');
say('   the run changes nothing else). repainted: share of the picture that differs from the picture');
say('   of the plain random file; well above "shown" means the run also changed the whole picture.');
say();
say(table(
  ['style', 'family', 'texture', 'shape', 'size', 'zeros shown', 'located', 'repainted', 'text shown', 'located', 'repainted'],
  results.map((r) => [
    r.key, `${pct(r.family)} (${pct(r.familyByStructure)})`, `${pct(r.texture)} (${pct(r.textureByStructure)})`, `${f2(r.followsShape)} (${f2(r.followsShapeStructure)})`, f2(r.followsSize),
    r.position.zeros.shown.map(pct).join(' '), pct(r.position.zeros.located), pct(r.position.zeros.repainted),
    r.position.text.shown.map(pct).join(' '), pct(r.position.text.located), pct(r.position.text.repainted),
  ]),
));
say();
say('   Where the area that follows the run lies for zeros at the start, middle and end: its centre (x, y as a');
say('   share of the picture) and its mean distance from the middle of the picture (r; 100% = half');
say('   the width). A run that reads down the page moves y; one that reads outward moves r.');
say();
say(table(
  ['style', 'start x, y, r', 'middle x, y, r', 'end x, y, r'],
  results.map((r) => [r.key, ...r.position.zeros.centre.map(([x, y, rad]) => (Number.isFinite(x) ? `${pct(x)}, ${pct(y)}, ${pct(rad)}` : 'no change'))]),
));
say();

/* --------------------------------------------------------------------- text */

interface TextResult {
  id: string;
  name: string;
  files: number;
  titles: number;
  titlePatterns: number;
  openings: number;
  /** Mean share of shared tokens between the openings of unrelated files, and of near-copies. */
  alike: number;
  alikeEdit: number;
  alikeInsert: number;
  alikeHalf: number;
  /** Share of paragraphs a one-byte edit leaves untouched. */
  keptEdit: number;
  /** Sentence patterns seen in the set, of those the genre has, and how evenly they are used (1 = evenly). */
  patternsSeen: number;
  patterns: number;
  evenness: number;
  /** Share of sentences written with the commonest pattern. */
  top: number;
  /** Largest difference in pattern use between text-like and noise-like source files (share of sentences). */
  kindGap: number;
}

/**
 * The article writer, loaded only here and only if it loads: its code may be mid-change, and
 * the pictures should be measured either way.
 */
interface TextCode {
  writer: TextReader;
  genres: ReadonlyArray<{ id: string; name: { zh: string }; grammar: { lang: string; intro?: string; titles: readonly string[]; sentences: readonly string[] } }>;
  pieces(pattern: string): string[];
}
async function textCode(): Promise<TextCode | null> {
  try {
    const index = await import('../src/authors/fileart/text/index.ts');
    const codec = await import('../src/authors/fileart/text/codec.ts');
    return { writer: index.text, genres: index.GENRES, pieces: codec.pieces };
  } catch (error) {
    console.error(`articles skipped, the text code does not load: ${(error as Error).message}`);
    return null;
  }
}

const textResults: TextResult[] = [];
const code = WITH_TEXT ? await textCode() : null;
if (code) {
  const { writer, pieces } = code;
  // Small files of every kind; articles of large files run to megabytes and say nothing new here.
  const small = base.filter((f) => f.bytes.length >= 256 && f.bytes.length <= 24 << 10);
  const textAnchors = small.filter((f) => f.bytes.length >= 2048 && !LONE.has(f.kind)).slice(0, 6);
  const copies = textAnchors.flatMap((a) => (['edit', 'insert', 'half'] as const).map((r) => derive(a, r)));
  const tokens = (text: string, zh: boolean): Set<string> => {
    const out = new Set<string>();
    if (zh) {
      const t = text.replace(/\s+/g, '');
      for (let i = 0; i + 1 < t.length; i++) out.add(t.slice(i, i + 2));
    } else for (const w of text.toLowerCase().split(/[^a-z']+/)) if (w) out.add(w);
    return out;
  };
  const jaccard = (a: Set<string>, b: Set<string>) => {
    let both = 0;
    for (const t of a) if (b.has(t)) both++;
    return a.size + b.size - both ? both / (a.size + b.size - both) : 1;
  };
  for (const g of code.genres) {
    if (ONLY && !ONLY.includes(g.id) && !ONLY.includes('text')) continue;
    const zh = g.grammar.lang === 'zh';
    const skip = g.grammar.intro ? 1 : 0;
    const write = (f: TestFile) => writer.read({ bytes: f.bytes, profile: f.profile, style: g.id });
    const works = small.map(write);
    const openings = works.map((w) => w.paragraphs[skip] ?? '');
    const sets = openings.map((o) => tokens(o, zh));
    let alike = 0;
    let pairs = 0;
    for (let i = 0; i < sets.length; i++) {
      for (let j = i + 1; j < sets.length; j++) {
        alike += jaccard(sets[i], sets[j]);
        pairs++;
      }
    }
    const byRelation: Record<string, number[]> = { edit: [], insert: [], half: [] };
    const kept: number[] = [];
    for (const c of copies) {
      const a = works[small.findIndex((f) => f.id === c.of)];
      const b = write(c);
      byRelation[c.relation!].push(jaccard(tokens(a.paragraphs[skip] ?? '', zh), tokens(b.paragraphs[skip] ?? '', zh)));
      if (c.relation === 'edit') {
        const other = new Set(b.paragraphs);
        kept.push(a.paragraphs.filter((p) => other.has(p)).length / a.paragraphs.length);
      }
    }
    // Sentence patterns, told apart by the longest stretch of fixed text that only they contain.
    const literal = g.grammar.sentences.map((p) => pieces(p).filter((x) => !x.startsWith('{')));
    const marks = literal.map((own, k) => {
      const others = literal.filter((_, j) => j !== k).map((l) => l.join('\u0000'));
      return own.filter((x) => x.trim().length >= 2 && !others.some((o) => o.includes(x))).sort((a, b) => b.length - a.length)[0];
    });
    const use = (w: { paragraphs: string[] }) => {
      const body = w.paragraphs.slice(skip, skip + 400).join('\n');
      return marks.map((m) => (m ? body.split(m).length - 1 : 0));
    };
    const total = marks.map(() => 0);
    const textLike = marks.map(() => 0);
    const noiseLike = marks.map(() => 0);
    works.forEach((w, i) => {
      const counts = use(w);
      const d = shapeOf(small[i].profile).dominant;
      counts.forEach((c, k) => {
        total[k] += c;
        if (d === 'text') textLike[k] += c;
        if (d === 'dense') noiseLike[k] += c;
      });
    });
    const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
    const all = sum(total);
    let entropy = 0;
    for (const c of total) if (c) entropy -= (c / all) * Math.log2(c / all);
    const marked = marks.filter(Boolean).length;
    const kindGap = Math.max(...marks.map((_, k) => Math.abs(textLike[k] / Math.max(1, sum(textLike)) - noiseLike[k] / Math.max(1, sum(noiseLike)))));
    const avg = (v: number[]) => (v.length ? sum(v) / v.length : NaN);
    textResults.push({
      id: g.id,
      name: g.name.zh,
      files: small.length,
      titles: new Set(works.map((w) => w.title)).size,
      titlePatterns: g.grammar.titles.length,
      openings: new Set(openings).size,
      alike: alike / Math.max(1, pairs),
      alikeEdit: avg(byRelation.edit),
      alikeInsert: avg(byRelation.insert),
      alikeHalf: avg(byRelation.half),
      keptEdit: avg(kept),
      patternsSeen: total.filter((c) => c > 0).length,
      patterns: marked,
      evenness: marked > 1 ? entropy / Math.log2(marked) : NaN,
      top: all ? Math.max(...total) / all : NaN,
      kindGap,
    });
  }
  console.log(`articles measured in ${elapsed()}`);

  say('4. Articles (built-in genres)');
  say(`   ${textResults[0]?.files ?? 0} small files (256 bytes to 24 KB) of every kind. titles, openings: how many differ.`);
  say('   alike: share of words (English) or character pairs (Chinese) two opening paragraphs have in');
  say('   common, for unrelated files, then for a one-byte edit, a 16-byte insertion and the first half.');
  say('   kept: share of paragraphs a one-byte edit leaves as they were.');
  say('   patterns: sentence patterns that turn up, of those that can be told apart by their fixed');
  say('   text; even: how evenly they are used (1.00 = all equally often); top: the share of');
  say('   sentences written with the commonest pattern.');
  say('   kind gap: the largest difference in how often any one pattern is used between text-like');
  say('   and noise-like source files, as a share of sentences.');
  say();
  say(table(
    ['genre', 'titles', 'of patterns', 'openings', 'alike', 'edit', 'insert', 'half', 'kept', 'patterns', 'even', 'top', 'kind gap'],
    textResults.map((t) => [
      `${t.id} ${t.name}`, `${t.titles}/${t.files}`, String(t.titlePatterns), `${t.openings}/${t.files}`, pct(t.alike), pct(t.alikeEdit), pct(t.alikeInsert), pct(t.alikeHalf),
      pct(t.keptEdit), `${t.patternsSeen}/${t.patterns}`, f2(t.evenness), pct(t.top), pct(t.kindGap),
    ]),
  ));
  say();
}

say('Files');
say();
say(table(
  ['id', 'bytes', 'family', 'dominant', 'source'],
  base.map((f, i) => [f.id, String(f.bytes.length), families[i], dominants[i], f.source]),
));

writeFileSync(join(OUT, 'results.txt'), report);
writeFileSync(join(OUT, 'results.json'), JSON.stringify({
  files: base.map((f, i) => ({ id: f.id, kind: f.kind, bytes: f.bytes.length, family: families[i], dominant: dominants[i], shares: shapes[i].shares, source: f.source })),
  anchors: anchors.map((a) => a.id),
  acrossStyles: yard,
  profile: { family: profileFamily, texture: profileTexture },
  chance: { family: majority(families), texture: majority(dominants) },
  styles: results,
  text: textResults,
}, null, 1));
console.log(report);

/* -------------------------------------------------------------------- sheets */

if (WITH_SHEETS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const size = (n: number) => (n < 1024 ? `${n} B` : n < 1 << 20 ? `${Math.round(n / 1024)} KB` : `${(n / (1 << 20)).toFixed(1)} MB`);
  const sheet = async (path: string, title: string, columns: number, cells: Array<{ url: string; caption: string }>, tile = TW) => {
    const figures = cells.map((c) => `<figure><img src="${c.url}" width="${tile}" height="${(tile * TH) / TW}"><figcaption>${c.caption}</figcaption></figure>`).join('');
    await page.setContent(
      `<!DOCTYPE html><html><body style="margin:0;padding:10px;background:#777;font:11px/1.25 Arial,sans-serif;color:#fff;width:max-content"><style>figure{margin:0}figcaption{height:28px;overflow:hidden;padding:2px 1px 4px;width:${tile}px;box-sizing:border-box}img{display:block}</style>` +
      `<div style="font-size:14px;padding:0 0 8px">${title}</div><div style="display:grid;grid-template-columns:repeat(${columns},${tile}px);gap:4px 8px">${figures}</div></body></html>`,
    );
    await page.locator('body').screenshot({ path });
  };

  // One file of every kind, and a second one beside it for a few kinds, so that two files of
  // one kind can be compared at a glance.
  const TWICE = ['txt-en', 'json', 'pdf', 'jpg', 'wav', 'exe'];
  const shown: number[] = [];
  for (const k of new Set(base.map((f) => f.kind))) {
    const of = base.map((f, i) => (f.kind === k ? i : -1)).filter((i) => i >= 0);
    shown.push(of[of.length >> 1]);
    if (TWICE.includes(k) && of.length > 1) shown.push(of[of.length >> 1 ? (of.length >> 1) - 1 : 1]);
  }

  for (let s = 0; s < styles.length; s++) {
    const st = styles[s];
    await sheet(join(OUT, `sheet-${st.key}.png`), `${st.key} ${st.name}: ${shown.length} different files`, 8,
      shown.map((i) => ({ url: tiles[s][i], caption: `${base[i].id}<br>${size(base[i].bytes.length)}, ${dominants[i]}` })), 160);
    const rows = anchors.slice(0, 6);
    const cells: Array<{ url: string; caption: string }> = [];
    for (const a of rows) {
      const ai = fileIndex.get(a.id)!;
      cells.push({ url: tiles[s][ai], caption: `${a.id}<br>${size(a.bytes.length)}` });
      for (const r of RELATIONS) {
        const ci = fileIndex.get(`${a.id}~${r}`)!;
        const d = distance(feats[s][ai], feats[s][ci]);
        cells.push({ url: tiles[s][ci], caption: `${RELATION_NOTE[r]}<br>d ${f2(d.d)}, changed ${pct(d.changed)}` });
      }
    }
    await sheet(join(OUT, `pairs-${st.key}.png`), `${st.key} ${st.name}: a file and its near-copies (unrelated files are ${f2(results[s].unrelated.mean)} apart)`, 7, cells, 160);
  }
  const per = Math.ceil(styles.length / 2);
  for (let part = 0; part * per < styles.length; part++) {
    const cells: Array<{ url: string; caption: string }> = [];
    for (let s = part * per; s < Math.min(styles.length, part * per + per); s++) {
      for (const p of positions) cells.push({ url: tiles[s][fileIndex.get(p.id)!], caption: `${styles[s].id}<br>${p.id.slice(4)}` });
    }
    await sheet(join(OUT, `position-${part + 1}.png`), 'A run a fifth of the file long, moved through a random file', positions.length, cells, 128);
  }
  console.log(`sheets written in ${elapsed()}`);
}

await browser.close();
console.log(`done in ${elapsed()}: ${OUT}`);
