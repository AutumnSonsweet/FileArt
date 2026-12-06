/**
 * How big each work is beside the file it was made from, and whether and how fast the file
 * comes back out of it: the WAV, the PNG and the article, for files from a few bytes to 10 MB.
 * A work is nearly always larger than its file; the tables say by how much.
 *
 *   npm run ratios                    # needs dist/ (npm run build) for the pictures
 *   npm run ratios -- --out file.json # where to write the numbers (default samples-out/ratios.json)
 *   npm run ratios -- --no-pictures   # skip the part that needs a browser
 *   npm run ratios -- --quick         # leave out the 10 MB file
 *
 * Music and articles are made here, as the page's worker makes them. Pictures are downloaded
 * from the page itself, because a PNG that carries the file is drawn by the browser; the page is
 * served from dist/ by a preview server of this script's own. Times depend on the machine.
 */

import { type ChildProcess, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { type Page, chromium } from 'playwright';
import { extract, pack, seal, wavWith } from '../src/app/embed.ts';
import { MAX_BYTES, MAX_TEXT_BYTES } from '../src/app/protocol.ts';
import { type Theme, themes } from '../src/authors/catalog.ts';
import { AUTHORS, CATALOG, findAuthor } from '../src/authors/index.ts';
import { build } from '../src/authors/fileart/text/carrier.ts';
import { profileFile } from '../src/core/profile.ts';
import { loadBank } from '../src/render/audio/bank.ts';
import { encodeMidi, encodeWav } from '../src/render/audio/export.ts';
import { renderScore, scoreSeconds } from '../src/render/audio/render.ts';
import { plainText } from '../src/render/text.ts';
import { SAMPLES, noise } from '../src/samples.ts';
import { STRINGS } from '../src/ui/i18n.ts';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const at = args.indexOf(name);
  if (at >= 0) args.splice(at, 1);
  return at >= 0;
};
const outAt = args.indexOf('--out');
const out = outAt >= 0 ? args.splice(outAt, 2)[1] : 'samples-out/ratios.json';
const pictures = !flag('--no-pictures');
const quick = flag('--quick');

/* -------------------------------------------------------------------- files */

/** Half one repeated line of text, half noise: what scripts/perf.ts times. */
function halfText(n: number): Uint8Array {
  const line = new TextEncoder().encode('The quick brown fox jumps over the lazy dog. 床前明月光，疑是地上霜。\n');
  const bytes = noise(n, 3);
  for (let i = 0; i < n >> 1; i++) bytes[i] = line[i % line.length];
  return bytes;
}

const sample = (id: string) => SAMPLES.find((s) => s.id === id)!;
/** This repository's two READMEs: real prose in two languages, so the figure moves when they are edited. */
const prose = () => new Uint8Array(Buffer.concat([readFileSync('README.en.md'), readFileSync('README.md')]));

interface Input {
  id: string;
  name: string;
  what: string;
  bytes: Uint8Array;
}

const INPUTS: Input[] = [
  ...['poem', 'sonnet', 'hello', 'zip', 'pi', 'mandelbrot', 'a440'].map((id) => ({ id, name: sample(id).name, what: sample(id).note.zh, bytes: sample(id).bytes() })),
  { id: 'prose', name: 'readme.txt', what: '中英文说明文档', bytes: prose() },
  { id: 'noise64k', name: 'noise-64k.bin', what: '64 KB 随机数据', bytes: noise(65536, 1) },
  { id: 'half1m', name: 'half-text-1m.bin', what: '1 MB，一半是重复的一行文字，一半随机', bytes: halfText(1024 * 1024) },
  ...(quick ? [] : [{ id: 'half10m', name: 'half-text-10m.bin', what: '10 MB，一半是重复的一行文字，一半随机', bytes: halfText(MAX_BYTES) }]),
];

const same = (a: Uint8Array | null | undefined, b: Uint8Array) => !!a && a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.length), Buffer.from(b.buffer, b.byteOffset, b.length)) === 0;
const ms = (since: number) => Math.round(performance.now() - since);

/* -------------------------------------------------------------------- music */

const MUSIC = ['fileart/piano', 'claude-fable-5.2/loom-song'];

interface MusicRow {
  theme: string;
  seconds: number;
  wav: number;
  midi: number;
  /** Bytes hidden in the WAV: the file, deflated when that is smaller, and a short head. 0 when the piece is too short to hold it. */
  payload: number;
  /** Bits of each sample given up to the file. */
  bits: number;
  restores: boolean;
  /** Time to compose and render, to hide the file, and to read it back. */
  makeMs: number;
  hideMs: number;
  readMs: number;
}

async function music(file: Uint8Array): Promise<MusicRow[]> {
  const profile = profileFile(file);
  const rows: MusicRow[] = [];
  for (const theme of MUSIC) {
    const [author, style] = theme.split('/');
    let t = performance.now();
    const score = findAuthor(author).music!.read({ bytes: file, profile, style });
    const bank = await loadBank(score.tracks.flatMap((tr) => (tr.patch.sampled && tr.notes.length ? [tr.patch.sampled] : [])));
    const wav = encodeWav(renderScore(score, undefined, bank));
    const makeMs = ms(t);
    t = performance.now();
    const payload = seal(await pack(file), theme);
    const made = wavWith(wav, payload);
    const hideMs = ms(t);
    t = performance.now();
    const back = made ? await extract(new Uint8Array(made.wav), MAX_BYTES) : null;
    rows.push({
      theme,
      seconds: scoreSeconds(score),
      wav: wav.byteLength,
      midi: encodeMidi(score).length,
      payload: made ? payload.length : 0,
      bits: made?.k ?? 0,
      restores: same(back?.bytes, file),
      makeMs,
      hideMs,
      readMs: made ? ms(t) : 0,
    });
  }
  return rows;
}

/* --------------------------------------------------------------------- text */

interface TextRow {
  theme: string;
  name: string;
  lang: string;
  chars: number;
  /** The article saved as UTF-8. */
  bytes: number;
  restores: boolean;
  writeMs: number;
  readMs: number;
}

function texts(file: Uint8Array): TextRow[] {
  const profile = profileFile(file);
  const rows: TextRow[] = [];
  for (const author of AUTHORS) {
    for (const style of author.text?.styles ?? []) {
      let t = performance.now();
      const plain = plainText(author.text!.read({ bytes: file, profile, style: style.id }));
      const writeMs = ms(t);
      t = performance.now();
      const back = author.text!.decode!(plain);
      rows.push({
        theme: `${author.id}/${style.id}`,
        name: style.name.zh,
        lang: style.lang ?? 'zh',
        chars: [...plain].length,
        bytes: Buffer.byteLength(plain, 'utf8'),
        restores: same(back?.bytes, file),
        writeMs,
        readMs: ms(t),
      });
    }
  }
  return rows;
}

/* ----------------------------------------------------------------- pictures */

interface PictureRow {
  theme: string;
  name: string;
  /** The picture alone. */
  png: number;
  svg: number;
  /** The PNG that carries the file, and its size in pixels. */
  carrier: number;
  width: number;
  height: number;
  carrierMs: number;
}

interface Restore {
  theme: string;
  restores: boolean;
  ms: number;
}

const t = STRINGS.zh;
const offered = themes(CATALOG, 'image').filter((th) => !th.style.lang || th.style.lang === 'zh');
const label = (th: Theme) => `${th.author.id}/${th.style.id}`;
/** Themes whose carrier is dropped back in: one drawn as SVG and one as pixels. */
const RESTORED = ['fileart/flow', 'claude-fable-5.2/cloth'];
/** For the largest file only these are drawn. */
const FEW = ['fileart/flow', 'fileart/stars', 'opensource/bin2png', 'claude-fable-5.2/cloth'];

async function download(page: Page, button: string): Promise<Buffer> {
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 300_000 }), page.getByRole('button', { name: button, exact: true }).click()]);
  return readFileSync((await file.path())!);
}

async function drawn(page: Page): Promise<void> {
  await page.locator('.frame img').waitFor({ timeout: 300_000 });
  await page.waitForFunction(() => {
    const el = document.querySelector<HTMLImageElement>('.frame img');
    return !!el && el.complete && el.naturalWidth > 0;
  }, undefined, { timeout: 300_000 });
}

async function picturesOf(page: Page, input: Input, scratch: string): Promise<{ rows: PictureRow[]; restores: Restore[] }> {
  const path = join(scratch, input.name);
  writeFileSync(path, input.bytes);
  await page.locator('.brand').click();
  await page.locator('input[type=file]').first().setInputFiles(path);
  await page.locator('.hash button').waitFor({ timeout: 120_000 });
  await page.getByRole('tab', { name: t.media.image }).click();
  const rows: PictureRow[] = [];
  const kept = new Map<string, string>();
  for (const th of offered) {
    if (input.bytes.length > MAX_TEXT_BYTES && !FEW.includes(label(th))) continue;
    await page.getByRole('radio', { name: th.style.name.zh, exact: true }).click();
    await drawn(page);
    const png = await download(page, t.savePng);
    const svg = (await page.getByRole('button', { name: t.saveSvg, exact: true }).count()) ? (await download(page, t.saveSvg)).length : 0;
    const started = performance.now();
    const carrier = await download(page, t.saveCarrierPng);
    const carrierMs = ms(started);
    rows.push({ theme: label(th), name: th.style.name.zh, png: png.length, svg, carrier: carrier.length, width: carrier.readUInt32BE(16), height: carrier.readUInt32BE(20), carrierMs });
    if (RESTORED.includes(label(th))) {
      const file = join(scratch, `${input.id}-${th.style.id}.png`);
      writeFileSync(file, carrier);
      kept.set(label(th), file);
    }
  }
  const restores: Restore[] = [];
  for (const [theme, file] of kept) {
    await page.locator('.brand').click();
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: t.restoreChoose }).click()]);
    const started = performance.now();
    await chooser.setFiles(file);
    await page.locator('.restored, .intro .notice').first().waitFor({ timeout: 300_000 });
    const took = ms(started);
    const back = (await page.locator('.restored').count()) ? await download(page, t.saveRestored) : null;
    restores.push({ theme, restores: same(back, input.bytes), ms: took });
  }
  return { rows, restores };
}

/* ---------------------------------------------------------------------- run */

const size = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`);
const times = (n: number, of: number) => (of ? `${n / of >= 100 ? Math.round(n / of) : (n / of).toPrecision(3)}×` : '');
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

let server: ChildProcess | null = null;
let page: Page | null = null;
const scratch = mkdtempSync(join(tmpdir(), 'fileart-ratios-'));
const browser = pictures ? await chromium.launch() : null;
if (browser) {
  const url = 'http://localhost:4198/';
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4198', '--strictPort', '--bypass-lock'], { stdio: ['ignore', 'ignore', 'pipe'] });
  server = child;
  for (let i = 0; ; i++) {
    if (child.exitCode !== null) throw new Error('Preview server stopped; run npm run build first');
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    if (i === 300) throw new Error('Preview server did not answer within 30 s');
    await new Promise((r) => setTimeout(r, 100));
  }
  page = await (await browser.newContext({ locale: 'zh-CN', acceptDownloads: true })).newPage();
  await page.goto(url);
}

const results: unknown[] = [];
let lost = 0;
try {
  for (const input of INPUTS) {
    const n = input.bytes.length;
    const deflated = deflateRawSync(input.bytes).length;
    // What an article spells out: the length, then the file in sections, each compressed when that helps.
    const carried = n <= MAX_TEXT_BYTES ? build(input.bytes, 26, 0).bytes.length : 0;
    console.log(`\n${input.name}  ${size(n)}  (${input.what})`);
    console.log(`  deflate ${size(deflated)} ${times(deflated, n)}${carried ? `, article carrier ${size(carried)} ${times(carried, n)}` : ''}`);

    const m = await music(input.bytes);
    for (const r of m) {
      console.log(`  music ${r.theme}: ${r.seconds.toFixed(0)} s, WAV ${size(r.wav)} ${times(r.wav, n)}, MIDI ${size(r.midi)} ${times(r.midi, n)}, ${r.payload ? `carries ${size(r.payload)} in ${r.bits} bit(s) a sample, ${r.restores ? 'restores' : 'DOES NOT RESTORE'} in ${r.readMs} ms` : 'too short to carry the file'}`);
      if (r.payload && !r.restores) lost++;
    }

    const x = n <= MAX_TEXT_BYTES ? texts(input.bytes) : [];
    for (const lang of ['zh', 'en']) {
      const rows = x.filter((r) => r.lang === lang).sort((a, b) => a.bytes - b.bytes);
      if (!rows.length) continue;
      const [least, most] = [rows[0], rows[rows.length - 1]];
      const mid = median(rows.map((r) => r.bytes));
      console.log(`  text ${lang}: ${rows.length} themes, ${size(least.bytes)} ${times(least.bytes, n)} (${least.name}) to ${size(most.bytes)} ${times(most.bytes, n)} (${most.name}), median ${size(mid)} ${times(mid, n)}; write ${Math.min(...rows.map((r) => r.writeMs))}-${Math.max(...rows.map((r) => r.writeMs))} ms, read ${Math.min(...rows.map((r) => r.readMs))}-${Math.max(...rows.map((r) => r.readMs))} ms`);
    }
    const failed = x.filter((r) => !r.restores);
    if (failed.length) console.log(`  text DOES NOT RESTORE: ${failed.map((r) => r.theme).join(', ')}`);
    lost += failed.length;

    let p: { rows: PictureRow[]; restores: Restore[] } = { rows: [], restores: [] };
    if (page) {
      p = await picturesOf(page, input, scratch);
      const png = p.rows.map((r) => r.png);
      const carrier = p.rows.map((r) => r.carrier);
      console.log(`  picture: ${p.rows.length} themes, PNG ${size(Math.min(...png))} to ${size(Math.max(...png))}, median ${size(median(png))} ${times(median(png), n)}; with the file ${size(Math.min(...carrier))} to ${size(Math.max(...carrier))}, median ${size(median(carrier))} ${times(median(carrier), n)}`);
      for (const r of p.restores) console.log(`  picture ${r.theme}: ${r.restores ? 'restores' : 'DOES NOT RESTORE'} in ${r.ms} ms`);
      lost += p.restores.filter((r) => !r.restores).length;
    }
    results.push({ id: input.id, name: input.name, what: input.what, size: n, deflated, carried, music: m, text: x, pictures: p.rows, pictureRestores: p.restores });
  }
} finally {
  await browser?.close();
  server?.kill();
  rmSync(scratch, { recursive: true, force: true });
}

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ files: results }, null, 1));
console.log(`\n${out}${lost ? `\n${lost} work(s) did not give the file back` : '\nevery work gave its file back'}`);
process.exit(lost ? 1 : 0);
