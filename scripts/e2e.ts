/**
 * Drive the built site in Chromium the way a person would, and check that the page and the
 * Node build of every reader agree byte for byte.
 *
 *   npm run e2e                      # builds nothing; serves dist/ with vite preview
 *   npm run e2e -- https://host/path # checks a deployed copy
 *   npm run e2e -- --shots dir       # also saves screenshots
 */

import { type ChildProcess, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright';
import { extract } from '../src/app/embed.ts';
import { MAX_BYTES, TEXT_PREVIEW } from '../src/app/protocol.ts';
import { type Theme, themes } from '../src/authors/catalog.ts';
import { CATALOG, findAuthor } from '../src/authors/index.ts';
import { profileFile } from '../src/core/profile.ts';
import type { Artwork, Lang, Medium } from '../src/core/types.ts';
import { crc32, decodePng } from '../src/render/png.ts';
import { plainText } from '../src/render/text.ts';
import { CLASSICS, SAMPLES, noise } from '../src/samples.ts';
import { STRINGS } from '../src/ui/i18n.ts';

const args = process.argv.slice(2);
const shotsAt = args.indexOf('--shots');
const shots = shotsAt >= 0 ? args.splice(shotsAt, 2)[1] : null;
let url = args[0];
let server: ChildProcess | null = null;

if (!url) {
  url = 'http://localhost:4199/';
  // A private server for this run. Vite allows one preview per project unless told otherwise,
  // and a preview left open for manual testing must not block the checks.
  const args = ['node_modules/vite/bin/vite.js', 'preview', '--port', '4199', '--strictPort', '--bypass-lock'];
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  server = child;
  let log = '';
  child.stderr!.on('data', (chunk) => (log += chunk));
  for (let i = 0; ; i++) {
    if (child.exitCode !== null) throw new Error(`Preview server stopped:\n${log}`);
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    if (i === 300) {
      child.kill();
      throw new Error(`Preview server did not answer within 30 s\n${log}`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

let failures = 0;
function check(ok: boolean, what: string): void {
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`);
  if (!ok) failures++;
}

const builtin = findAuthor('fileart');
const sample = SAMPLES.find((s) => s.id === 'zip')!;
const bytes = sample.bytes();
const profile = profileFile(bytes);
const sha = createHash('sha256').update(bytes).digest('hex');
const scratch = mkdtempSync(join(tmpdir(), 'fileart-e2e-'));

/** Themes the interface offers in a language, in the order it shows them. */
const offered = (medium: Medium, lang: Lang) => themes(CATALOG, medium).filter((th) => !th.style.lang || th.style.lang === lang);
/** How a check names a theme. */
const label = (th: Theme) => `${th.author.id}/${th.style.id}`;
/** Text as words, ignoring how lines wrap. */
const words = (s: string) => s.replace(/\s+/g, '');

async function shot(page: Page, name: string): Promise<void> {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

/** Whether every gallery thumbnail has loaded. */
function galleryDrawn(page: Page, selector = '.gallery img', n = CLASSICS.length): Promise<boolean> {
  const done = ([sel, count]: [string, number]) =>
    [...document.querySelectorAll<HTMLImageElement>(sel)].filter((i) => i.complete && i.naturalWidth > 0).length === count;
  return page.waitForFunction(done, [selector, n] as [string, number], { timeout: 30_000 }).then(() => true, () => false);
}

/** When the last download was asked for. */
let lastDownload = 0;

async function downloaded(page: Page, label: string): Promise<{ name: string; data: Buffer }> {
  // Chromium drops, without a word, an eleventh download that comes within a second of the first
  // of the ten before it. The articles are quick enough to get there, so keep the clicks apart.
  const early = lastDownload + 150 - Date.now();
  if (early > 0) await page.waitForTimeout(early);
  lastDownload = Date.now();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: label }).click()]);
  return { name: file.suggestedFilename(), data: readFileSync((await file.path())!) };
}

const browser = await chromium.launch();

/* What people do to a work after downloading it, all without loss: the restore box undoes each. */

/** A ZIP holding one stored file. */
function zipOf(name: string, data: Buffer): Buffer {
  const n = Buffer.from(name);
  const crc = crc32(data) >>> 0;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(n.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + n.length, 12);
  end.writeUInt32LE(30 + n.length + data.length, 16);
  return Buffer.concat([local, n, data, central, n, end]);
}

/** The picture as a 24-bit BMP. */
function bmpOf({ width, height, channels, data }: { width: number; height: number; channels: number; data: Uint8Array }): Buffer {
  const row = Math.ceil((width * 3) / 4) * 4;
  const out = Buffer.alloc(54 + row * height);
  out.write('BM', 0, 'latin1');
  out.writeUInt32LE(out.length, 2);
  out.writeUInt32LE(54, 10);
  out.writeUInt32LE(40, 14);
  out.writeInt32LE(width, 18);
  out.writeInt32LE(height, 22);
  out.writeUInt16LE(1, 26);
  out.writeUInt16LE(24, 28);
  out.writeUInt32LE(row * height, 34);
  for (let y = 0; y < height; y++) {
    const at = 54 + (height - 1 - y) * row;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * channels;
      out[at + x * 3] = data[i + 2];
      out[at + x * 3 + 1] = data[i + 1];
      out[at + x * 3 + 2] = data[i];
    }
  }
  return out;
}

/** Channels, rate and samples of a 16-bit WAV. */
function wavParts(wav: Buffer): { channels: number; rate: number; samples: Int16Array } {
  let at = 12;
  let channels = 0;
  let rate = 0;
  while (at + 8 <= wav.length) {
    const id = wav.toString('latin1', at, at + 4);
    const size = wav.readUInt32LE(at + 4);
    if (id === 'fmt ') {
      channels = wav.readUInt16LE(at + 10);
      rate = wav.readUInt32LE(at + 12);
    } else if (id === 'data') {
      const body = wav.subarray(at + 8, at + 8 + size);
      return { channels, rate, samples: new Int16Array(body.buffer.slice(body.byteOffset, body.byteOffset + body.length)) };
    }
    at += 8 + size + (size & 1);
  }
  throw new Error('No data chunk');
}

/** The WAV saved again with 24-bit or 32-bit float samples. */
function widen(wav: Buffer, kind: 'pcm24' | 'float'): Buffer {
  const { channels, rate, samples } = wavParts(wav);
  const width = kind === 'pcm24' ? 3 : 4;
  const out = Buffer.alloc(44 + samples.length * width);
  out.write('RIFF', 0, 'latin1');
  out.writeUInt32LE(out.length - 8, 4);
  out.write('WAVEfmt ', 8, 'latin1');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(kind === 'pcm24' ? 1 : 3, 20);
  out.writeUInt16LE(channels, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * channels * width, 28);
  out.writeUInt16LE(channels * width, 32);
  out.writeUInt16LE(width * 8, 34);
  out.write('data', 36, 'latin1');
  out.writeUInt32LE(samples.length * width, 40);
  for (let i = 0; i < samples.length; i++) {
    if (kind === 'pcm24') out.writeIntLE(samples[i] * 256, 44 + i * 3, 3);
    else out.writeFloatLE(samples[i] / 32768, 44 + i * 4);
  }
  return out;
}

/** The WAV as FLAC with verbatim subframes: lossless, if not small. */
function flacOf(wav: Buffer): Buffer {
  const { channels, rate, samples } = wavParts(wav);
  const frames = samples.length / channels;
  const crc8 = (b: number[]) => b.reduce((c, x) => {
    c ^= x;
    for (let k = 0; k < 8; k++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff;
    return c;
  }, 0);
  const crc16 = (b: Buffer) => {
    let c = 0;
    for (const x of b) {
      c ^= x << 8;
      for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x8005) & 0xffff : (c << 1) & 0xffff;
    }
    return c;
  };
  const info = Buffer.alloc(34);
  info.writeUInt16BE(4096, 0);
  info.writeUInt16BE(4096, 2);
  // Rate (20 bits), channels - 1 (3), bits per sample - 1 (5), total samples (36), then an MD5 left empty.
  const packed = (BigInt(rate) << 44n) | (BigInt(channels - 1) << 41n) | (15n << 36n) | BigInt(frames);
  info.writeBigUInt64BE(packed, 10);
  const parts: Buffer[] = [Buffer.from('fLaC', 'latin1'), Buffer.from([0x80, 0, 0, 34]), info];
  for (let n = 0, start = 0; start < frames; n++, start += 4096) {
    const size = Math.min(4096, frames - start);
    const head = [0xff, 0xf8, (size === 4096 ? 0xc0 : 0x70) | 0x0, ((channels - 1) << 4) | 0x08];
    // Frame number, UTF-8 style.
    if (n < 0x80) head.push(n);
    else if (n < 0x800) head.push(0xc0 | (n >> 6), 0x80 | (n & 63));
    else head.push(0xe0 | (n >> 12), 0x80 | ((n >> 6) & 63), 0x80 | (n & 63));
    if (size !== 4096) head.push((size - 1) >> 8, (size - 1) & 255);
    head.push(crc8(head));
    const body = Buffer.alloc(channels * (1 + size * 2));
    for (let c = 0, at = 0; c < channels; c++) {
      body[at++] = 0x02;
      for (let i = 0; i < size; i++, at += 2) body.writeInt16BE(samples[(start + i) * channels + c], at);
    }
    const frame = Buffer.concat([Buffer.from(head), body]);
    const foot = Buffer.alloc(2);
    foot.writeUInt16BE(crc16(frame));
    parts.push(frame, foot);
  }
  return Buffer.concat(parts);
}

/** Open the zip example through the file picker and check the file card. */
async function openSample(page: Page, _lang: Lang, scheme: string): Promise<void> {
  await page.locator('input[type=file]').setInputFiles({ name: sample.name, mimeType: 'application/zip', buffer: Buffer.from(sample.bytes()) });
  await page.locator('.file-name').waitFor();
  await page.locator('.hash button').waitFor();
  check((await page.locator('.hash').textContent())?.includes(sha.slice(0, 12)) ?? false, `${scheme}: SHA-256 matches`);
}

/** Every text genre of the language shows the same words as Node; returns the last one's download. */
async function texts(page: Page, lang: Lang, scheme: string): Promise<{ name: string; data: Buffer; style: string }> {
  const t = STRINGS[lang];
  await page.getByRole('tab', { name: t.media.text }).click();
  const genres = offered('text', lang);
  const radios = await page.getByRole('radio').allInnerTexts();
  check(radios.join('|') === genres.map((g) => g.style.name[lang]).join('|'), `${scheme}: text offers the ${lang} themes (${radios.join(', ')})`);
  let last: { name: string; data: Buffer; style: string } = { name: '', data: Buffer.alloc(0), style: '' };
  for (const th of genres) {
    const { id, name } = th.style;
    await page.getByRole('radio', { name: name[lang], exact: true }).click();
    await page.locator(`.genre-${id} h2`).waitFor({ timeout: 60_000 });
    const piece = findAuthor(th.author.id).text!.read({ bytes, profile, style: id });
    const page_ = await page.locator('.piece h2, .piece p:not(.more)').allInnerTexts();
    const expected = [piece.title, ...piece.paragraphs.slice(0, TEXT_PREVIEW)];
    check(words(page_.join('')) === words(expected.join('')), `${scheme}: text ${label(th)} matches Node`);
    const txt = await downloaded(page, t.saveTxt);
    check(txt.data.toString('utf8') === plainText(piece), `${scheme}: text ${label(th)} TXT is the whole article`);
    last = { ...txt, style: id };
    await shot(page, `${scheme}-text-${id}`);
  }
  return last;
}

/** Drop an article back in: the file comes back, byte for byte. */
async function restores(page: Page, lang: Lang, scheme: string, file: { name: string; path?: string; data?: Buffer }, original: Uint8Array): Promise<void> {
  const t = STRINGS[lang];
  const input = page.locator('input[type=file]');
  if (file.path) await input.setInputFiles(file.path);
  else await input.setInputFiles({ name: file.name, mimeType: 'text/plain', buffer: file.data! });
  const restored = await page.locator('.restored').waitFor({ timeout: 60_000 }).then(() => true, () => false);
  check(restored, `${scheme}: ${file.name} is read as an article`);
  if (!restored) return;
  const back = await downloaded(page, t.saveRestored);
  check(Buffer.compare(back.data, Buffer.from(original)) === 0, `${scheme}: ${file.name} restores ${original.length} bytes exactly (${back.name})`);
}

try {
  for (const scheme of ['light', 'dark'] as const) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, acceptDownloads: true, locale: 'zh-CN' });
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    const t = STRINGS.zh;

    await page.goto(url);
    check((await page.locator('h1').textContent()) === t.heading, `${scheme}: intro shows in Chinese`);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: t.choose }).click()]);
    check(!chooser.isMultiple(), `${scheme}: the choose button opens a file chooser`);
    check(await galleryDrawn(page), `${scheme}: gallery draws all ${CLASSICS.length} examples`);
    await shot(page, `${scheme}-intro`);

    // The examples are real files: the browser's own decoders accept them.
    const media = CLASSICS.filter((s) => /\.(gif|bmp|wav)$/.test(s.name)).map((s): [string, number[]] => [s.name, [...s.bytes()]]);
    const refused = await page.evaluate(async (files) => {
      const bad: string[] = [];
      for (const [name, data] of files) {
        const blob = new Blob([new Uint8Array(data)]);
        try {
          if (name.endsWith('.wav')) await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
          else (await createImageBitmap(blob)).close();
        } catch {
          bad.push(name);
        }
      }
      return bad;
    }, media);
    check(refused.length === 0, `${scheme}: the browser decodes ${media.map(([n]) => n).join(', ')}${refused.length ? ` (refused ${refused.join(', ')})` : ''}`);

    await openSample(page, 'zh', scheme);
    check((await page.locator('select').count()) === 0, `${scheme}: themes are picked directly, with no model menu`);

    // Music: every style renders, plays, and exports the same MIDI as Node.
    const { encodeMidi } = await import('../src/render/audio/export.ts');
    for (const th of offered('music', 'zh')) {
      const { id, name } = th.style;
      await page.getByRole('radio', { name: name.zh, exact: true }).click();
      await page.locator('.roll').waitFor({ timeout: 60_000 });
      const midi = await downloaded(page, t.saveMidi);
      const expected = encodeMidi(findAuthor(th.author.id).music!.read({ bytes, profile, style: id }));
      check(Buffer.compare(midi.data, Buffer.from(expected)) === 0, `${scheme}: music ${label(th)} MIDI matches Node`);
      if (scheme === 'light') await shot(page, `${scheme}-music-${th.author.id}-${id}`);
    }
    await page.getByRole('button', { name: t.play }).click();
    await page.waitForTimeout(1200);
    const playing = await page.locator('audio').evaluate((a: HTMLAudioElement) => a.currentTime);
    check(playing > 0.3, `${scheme}: audio plays (${playing.toFixed(2)} s)`);
    check(await page.locator('.strip-head').isVisible(), `${scheme}: file strip follows playback`);
    await shot(page, `${scheme}-music`);
    await page.getByRole('button', { name: t.pause }).click();
    const wav = await downloaded(page, t.saveWav);
    const plain = wav.name.endsWith('.wav') && wav.data.subarray(0, 4).toString() === 'RIFF' && !(await extract(new Uint8Array(wav.data), MAX_BYTES));
    check(plain, `${scheme}: WAV downloads, the music alone`);
    // The sound itself, not only the notes: the page's samples are Node's, one for one.
    {
      const last = offered('music', 'zh').at(-1)!;
      const { encodeWav } = await import('../src/render/audio/export.ts');
      const { renderScore } = await import('../src/render/audio/render.ts');
      const { loadBank } = await import('../src/render/audio/bank.ts');
      const score = findAuthor(last.author.id).music!.read({ bytes, profile, style: last.style.id });
      const bank = await loadBank(score.tracks.flatMap((tr) => (tr.patch.sampled && tr.notes.length ? [tr.patch.sampled] : [])));
      const expected = Buffer.from(encodeWav(renderScore(score, undefined, bank)));
      let differing = wav.data.length === expected.length ? 0 : -1;
      if (differing === 0) for (let i = 0; i < expected.length; i++) if (wav.data[i] !== expected[i]) differing++;
      check(differing === 0, `${scheme}: music ${label(last)} WAV matches Node${differing > 0 ? ` (${differing} of ${expected.length} bytes differ)` : differing < 0 ? ' (lengths differ)' : ''}`);
    }

    // Images: every style shows, and SVGs match Node exactly.
    await page.getByRole('tab', { name: t.media.image }).click();
    for (const th of offered('image', 'zh')) {
      const { id, name } = th.style;
      await page.getByRole('radio', { name: name.zh, exact: true }).click();
      await page.locator('.frame img').waitFor({ timeout: 60_000 });
      await page.waitForFunction(() => {
        const el = document.querySelector<HTMLImageElement>('.frame img');
        return !!el && el.complete && el.naturalWidth > 0;
      });
      const art = findAuthor(th.author.id).image!.read({ bytes, profile, style: id }) as Artwork;
      if (art.kind === 'svg') {
        const svg = await downloaded(page, t.saveSvg);
        check(svg.data.toString('utf8') === art.svg, `${scheme}: image ${label(th)} SVG matches Node`);
      }
      // The plain PNG is the picture alone, at its own size; the file rides only in the other one.
      const png = await downloaded(page, t.savePng);
      const px = await decodePng(png.data);
      const [w, h] = art.kind === 'svg' ? [art.width, art.height] : [art.width * art.scale, art.height * art.scale];
      const alone = px?.width === w && px?.height === h && !(await extract(new Uint8Array(png.data), MAX_BYTES));
      check(alone, `${scheme}: image ${label(th)} PNG is the picture alone (${px?.width}x${px?.height})`);
      await shot(page, `${scheme}-image-${th.author.id}-${id}`);
    }

    // Texts, then the last one dropped back in.
    const article = await texts(page, 'zh', scheme);
    await restores(page, 'zh', scheme, article, bytes);
    check((await page.locator('.file-name').textContent()) === `${article.name.replace(/\.txt$/, '')}-restored.zip`, `${scheme}: restored file is named after its format`);
    await shot(page, `${scheme}-restored`);

    // The PNG and the WAV carry the file in their lowest bits; dropped back in, they give it back.
    const carriers: Partial<Record<'image' | 'music', { name: string; data: Buffer }>> = {};
    for (const medium of ['image', 'music'] as const) {
      await page.getByRole('tab', { name: t.media[medium] }).click();
      await page.locator(medium === 'image' ? '.frame img' : '.roll').waitFor({ timeout: 60_000 });
      const work = await downloaded(page, medium === 'image' ? t.saveCarrierPng : t.saveCarrierWav);
      carriers[medium] = work;
      if (medium === 'image') {
        // Chromium's own decoder sees the same pixels as png.ts, so the PNG is an ordinary one.
        const mine = (await decodePng(work.data))!;
        const fnv = (d: ArrayLike<number>, step: number) => {
          let h = 0x811c9dc5;
          for (let i = 0; i < d.length; i += step) for (let c = 0; c < 3; c++) h = Math.imul(h ^ d[i + c], 0x01000193);
          return h >>> 0;
        };
        const theirs = await page.evaluate(async (b64) => {
          const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([data]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
          const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
          ctx.drawImage(bitmap, 0, 0);
          const d = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
          let h = 0x811c9dc5;
          for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) h = Math.imul(h ^ d[i + c], 0x01000193);
          return { size: `${bitmap.width}x${bitmap.height}`, hash: h >>> 0 };
        }, work.data.toString('base64'));
        check(theirs.size === `${mine.width}x${mine.height}` && theirs.hash === fnv(mine.data, mine.channels), `${scheme}: Chromium reads ${work.name} (${theirs.size}) as png.ts does`);
      } else {
        // As base64: a long WAV spread into an array of numbers runs Node out of memory.
        const seconds = await page.evaluate(
          async (b64) => (await new OfflineAudioContext(2, 1, 44100).decodeAudioData(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer)).duration,
          work.data.toString('base64'),
        );
        check(seconds > 1, `${scheme}: Chromium decodes ${work.name} (${seconds.toFixed(1)} s)`);
      }
      // By path: Playwright refuses in-memory uploads over 50 MB, which a long WAV can reach.
      const path = join(scratch, work.name);
      writeFileSync(path, work.data);
      await page.locator('input[type=file]').setInputFiles(path);
      const expected = `${work.name.replace(/\.(png|wav)$/, '')}-restored.zip`;
      const named = await page
        .waitForFunction((n) => document.querySelector('.file-name')?.textContent === n, expected, { timeout: 60_000 })
        .then(() => true, () => false);
      check(named, `${scheme}: ${work.name} is read back as ${expected}`);
      if (!named) continue;
      const note = (await page.locator('.restored span').textContent()) ?? '';
      check(note.includes(medium === 'image' ? '图片' : '曲子'), `${scheme}: the note names the ${medium} (${note})`);
      const back = await downloaded(page, t.saveRestored);
      check(Buffer.compare(back.data, Buffer.from(bytes)) === 0, `${scheme}: ${work.name} restores ${bytes.length} bytes exactly`);
    }

    if (scheme === 'light' && carriers.image && carriers.music) {
      // The restore box reads works back after they were saved again without loss, and says why
      // when a file holds nothing to restore.
      const viaBox = async (file: { name: string; buffer: Buffer }): Promise<{ restored: Buffer | null; notice: string }> => {
        await page.locator('.brand').click();
        const path = join(scratch, file.name);
        writeFileSync(path, file.buffer);
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: t.restoreChoose }).click()]);
        await chooser.setFiles(path);
        await page.locator('.restored, .intro .notice').first().waitFor({ timeout: 120_000 });
        if (await page.locator('.restored').count()) return { restored: (await downloaded(page, t.saveRestored)).data, notice: '' };
        return { restored: null, notice: (await page.locator('.intro .notice').textContent()) ?? '' };
      };
      const png = carriers.image.data;
      const wav = carriers.music.data;
      const article = Buffer.from(plainText(builtin.text!.read({ bytes, profile, style: 'memo' })), 'utf8');
      const lossless: Array<[string, Buffer]> = [
        ['picture.zip', zipOf('picture.png', png)],
        ['picture.bmp', bmpOf((await decodePng(png))!)],
        ['music-24bit.wav', widen(wav, 'pcm24')],
        ['music-float.wav', widen(wav, 'float')],
        ['music.flac', flacOf(wav)],
        // Notepad's "Unicode": UTF-16 with a byte order mark.
        ['article-utf16.txt', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(article.toString('utf8'), 'utf16le')])],
      ];
      for (const [name, buffer] of lossless) {
        const { restored, notice } = await viaBox({ name, buffer });
        check(!!restored && Buffer.compare(restored, Buffer.from(bytes)) === 0, `${scheme}: the restore box reads back ${name}${notice ? ` (${notice})` : ''}`);
      }
      // A JPEG of the picture lost the file; the page says so.
      await page.locator('.brand').click();
      await page.getByRole('button', { name: 'mandelbrot.bmp' }).click();
      await page.getByRole('tab', { name: t.media.image }).click();
      const jpeg = await page.locator('.frame img').screenshot({ type: 'jpeg', quality: 95 });
      const lossy = await viaBox({ name: 'picture.jpg', buffer: jpeg });
      check(!lossy.restored && lossy.notice === t.notWork.lossyImage('picture.jpg'), `${scheme}: a JPEG is explained (${lossy.notice})`);
      // Dropped on the box, a file that is no work is not opened to convert.
      await page.locator('.brand').click();
      const dt = await page.evaluateHandle(() => {
        const d = new DataTransfer();
        d.items.add(new File(['hello\nworld\n'], 'notes.txt', { type: 'text/plain' }));
        return d;
      });
      await page.dispatchEvent('.restore-box', 'drop', { dataTransfer: dt });
      const said = await page.locator('.intro .notice').textContent({ timeout: 30_000 });
      check(said === t.notWork.text('notes.txt'), `${scheme}: a dropped text that is no article is explained (${said})`);
      await shot(page, `${scheme}-restore-box`);
    }

    // A real file through the file picker.
    await page.locator('input[type=file]').setInputFiles({ name: 'package.json', mimeType: 'application/json', buffer: readFileSync('package.json') });
    await page.waitForFunction(() => document.querySelector('.file-name')?.textContent === 'package.json');
    check((await page.locator('.facts').textContent())?.includes('JSON') ?? false, `${scheme}: picked file is profiled`);

    if (scheme === 'light') {
      // Over the limit: refused, unless it is an article, which can be far larger.
      await page.locator('input[type=file]').setInputFiles({ name: 'big.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(MAX_BYTES + 1) });
      const notice = await page.locator('.notice').textContent({ timeout: 30_000 });
      check(notice?.includes('big.bin') ?? false, `${scheme}: a file over the limit is refused (${notice})`);
      const large = noise(400 * 1024, 11);
      const big = plainText(builtin.text!.read({ bytes: large, profile: profileFile(large), style: 'speech' }));
      const path = join(scratch, 'large-speech.txt');
      writeFileSync(path, big);
      await restores(page, 'zh', `${scheme} (${(Buffer.byteLength(big) / 1048576).toFixed(1)} MB article)`, { name: 'large-speech.txt', path }, large);
    }

    // A gallery card opens its file with the picture style its thumbnail shows.
    await page.goto(url);
    await page.getByRole('button', { name: 'mandelbrot.bmp' }).click();
    await page.waitForFunction(() => document.querySelector('.file-name')?.textContent === 'mandelbrot.bmp');
    check((await page.locator('.facts').textContent())?.includes('BMP') ?? false, `${scheme}: gallery card opens its file`);
    await page.getByRole('tab', { name: t.media.image }).click();
    const kaleido = builtin.image!.styles.find((s) => s.id === 'kaleido')!.name.zh;
    check(await page.getByRole('radio', { name: kaleido, checked: true }).isVisible(), `${scheme}: gallery card keeps its picture style`);

    // Narrow screens keep everything inside the viewport, on a file and on the home page.
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const onFile = await overflow();
    check(onFile <= 0, `${scheme}: no horizontal overflow on a phone (${onFile}px)`);
    await shot(page, `${scheme}-phone`);
    await page.locator('.brand').click();
    // The card click above cut the first drawing short; coming back finishes it.
    check(await galleryDrawn(page), `${scheme}: gallery finishes drawing after an interruption`);
    const onHome = await overflow();
    check(onHome <= 0, `${scheme}: no horizontal overflow on the phone home page (${onHome}px)`);
    await shot(page, `${scheme}-phone-home`);

    check(errors.length === 0, `${scheme}: no console errors${errors.length ? `\n      ${errors.join('\n      ')}` : ''}`);
    await page.close();
  }

  // English: the root page in an English browser, the page under en/, and the switch to Chinese.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, locale: 'en-US' });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url);
    check((await page.locator('h1').textContent()) === STRINGS.en.heading && (await page.title()) === STRINGS.en.title, 'en: the root page is English in an English browser');
    await page.goto(`${url}en/`);
    check((await page.locator('h1').textContent()) === STRINGS.en.heading, 'en: intro shows in English');
    check((await page.title()) === STRINGS.en.title && (await page.locator('html').getAttribute('lang')) === 'en', 'en: title and lang are English');
    await shot(page, 'en-intro');
    await openSample(page, 'en', 'en');
    const article = await texts(page, 'en', 'en');
    // "Copy all" puts the whole article on the clipboard.
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: STRINGS.en.copyAll }).click();
    const copied = await page.getByRole('button', { name: STRINGS.en.copied }).waitFor({ timeout: 10_000 }).then(() => true, () => false);
    const clip = copied ? (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n') : '';
    check(copied && clip === article.data.toString('utf8'), 'en: Copy all copies the article');
    await restores(page, 'en', 'en', article, bytes);
    await page.getByRole('button', { name: STRINGS.en.other }).click();
    check(await page.getByRole('tab', { name: STRINGS.zh.media.music }).isVisible(), 'en: the language switch turns the page Chinese');
    check(page.url() === url, 'en: the switch moves the address to the Chinese page');
    await page.reload();
    check(await page.getByRole('button', { name: STRINGS.zh.other }).isVisible(), 'en: the language choice is remembered');
    await page.getByRole('button', { name: STRINGS.zh.other }).click();
    check(page.url() === `${url}en/` && (await page.locator('h1').textContent()) === STRINGS.en.heading, 'en: switching to English goes to the page under en/');
    check(errors.length === 0, `en: no console errors${errors.length ? `\n      ${errors.join('\n      ')}` : ''}`);
    await page.close();
  }
  // With the instrument recordings out of reach, the synthesizer plays and the page says so.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US' });
    await context.route('**/samples/*.bin', (route) => route.abort());
    const page = await context.newPage();
    await page.goto(`${url}en/`);
    await openSample(page, 'en', 'offline');
    const played = await page.locator('.roll').waitFor({ timeout: 120_000 }).then(() => true, () => false);
    check(played, 'offline: music is made without the recordings');
    check(await page.getByText(STRINGS.en.synthOnly).isVisible(), 'offline: the page says the synthesizer played');
    await context.close();
  }
} finally {
  await browser.close();
  server?.kill();
  rmSync(scratch, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
