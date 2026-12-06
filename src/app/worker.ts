/// <reference lib="webworker" />
/** Holds one file, profiles it once, and renders works on request off the main thread. */

import { AUTHORS, CATALOG, findAuthor } from '../authors/index.ts';
import { profileFile } from '../core/profile.ts';
import type { FileProfile } from '../core/types.ts';
import { encodeMidi, encodeWav } from '../render/audio/export.ts';
import { renderScore, scoreSeconds } from '../render/audio/render.ts';
import { plainText } from '../render/text.ts';
import { type Carried, extract, fromPixels } from './embed.ts';
import { members, zipData } from '../core/zip.ts';
import { inflate } from '../render/png.ts';
import {
  type FileSummary, type FromWorker, MAX_RESTORE_BYTES, MAX_BYTES, MAX_TEXT_BYTES, NOT_A_WORK, type RenderRequest, TEXT_PREVIEW, TOO_LARGE, TOO_LONG, type ToWorker, type Work,
} from './protocol.ts';

declare const self: DedicatedWorkerGlobalScope;

let file: { bytes: Uint8Array; profile: FileProfile } | null = null;

function post(message: FromWorker, transfer: Transferable[] = []): void {
  self.postMessage(message, transfer);
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

type Restored = NonNullable<FileSummary['restored']>;

function fromCarried(carried: Carried, dropped: number): Restored {
  const slash = carried.theme.indexOf('/');
  const [author, style] = slash < 0 ? ['', ''] : [carried.theme.slice(0, slash), carried.theme.slice(slash + 1)];
  return { medium: carried.medium, author, style, dropped, bytes: carried.bytes };
}

/**
 * Text as an editor may have saved it: UTF-8 with or without a byte order mark, UTF-16 with
 * one, or GBK, which Chinese Windows uses for "ANSI".
 */
function asText(bytes: Uint8Array): string | null {
  const decode = (label: string, b: Uint8Array) => {
    try {
      return new TextDecoder(label, { fatal: true }).decode(b);
    } catch {
      return null;
    }
  };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return decode('utf-16le', bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return decode('utf-16be', bytes.subarray(2));
  const body = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
  return decode('utf-8', body) ?? decode('gbk', body);
}

/** The file behind an article, picture or WAV FileArt made, if `bytes` is one. */
async function restore(bytes: Uint8Array): Promise<FileSummary['restored']> {
  if (bytes.length > MAX_RESTORE_BYTES) return null;
  const carried = await extract(bytes, MAX_BYTES);
  if (carried) return fromCarried(carried, bytes.length);
  // Articles open with a short title line, in whatever encoding.
  const newline = bytes.indexOf(0x0a);
  if (newline < 0 || newline > 800) return null;
  const text = asText(bytes);
  if (text === null) return null;
  for (const author of AUTHORS) {
    let found: ReturnType<NonNullable<NonNullable<typeof author.text>['decode']>> = null;
    try {
      found = author.text?.decode?.(text) ?? null;
    } catch {
      // A text that only looks like an article can break a reader; it is then not a work.
    }
    if (found) return { medium: 'text', author: author.id, style: found.style, dropped: bytes.length, bytes: found.bytes };
  }
  return null;
}

/**
 * A picture the browser can decode, read for a file in its pixels: a FileArt PNG saved again
 * without loss, as BMP, lossless WebP, or a PNG this page's own decoder does not read.
 */
async function fromBitmap(bytes: Uint8Array): Promise<Carried | null> {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return null;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  } catch {
    return null;
  }
  const { width, height } = bitmap;
  if (width * height > 1 << 26) {
    bitmap.close();
    return null;
  }
  const ctx = new OffscreenCanvas(width, height).getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    rgb[j] = rgba[i];
    rgb[j + 1] = rgba[i + 1];
    rgb[j + 2] = rgba[i + 2];
  }
  return fromPixels(rgb, MAX_BYTES);
}

/**
 * For the page's restore box: restore, and failing that look harder. A picture saved again in
 * another lossless format is decoded by the browser, and a ZIP is opened to try each work in it.
 */
async function restoreAny(bytes: Uint8Array, inZip = false): Promise<FileSummary['restored']> {
  const direct = await restore(bytes);
  if (direct) return direct;
  if (bytes.length > MAX_RESTORE_BYTES) return null;
  const pictured = await fromBitmap(bytes);
  if (pictured) return fromCarried(pictured, bytes.length);
  if (inZip) return null;
  for (const m of (members(bytes) ?? []).filter((e) => !e.dir && e.size <= MAX_RESTORE_BYTES).slice(0, 32)) {
    const data = zipData(bytes, m);
    if (!data || (m.method !== 0 && m.method !== 8)) continue;
    let inner: Uint8Array;
    try {
      inner = m.method === 0 ? data : await inflate(data, 'deflate-raw', m.size + 1);
    } catch {
      continue;
    }
    if (inner.length !== m.size) continue;
    const found = await restoreAny(inner, true);
    if (found) return { ...found, dropped: bytes.length };
  }
  return null;
}

async function load(blob: Blob, restoreOnly: boolean, plain: boolean): Promise<FileSummary> {
  let bytes = new Uint8Array(await blob.arrayBuffer());
  const restored = plain ? null : restoreOnly ? await restoreAny(bytes) : await restore(bytes);
  // Say what the file was, so the page can tell why it holds nothing to restore.
  if (restoreOnly && !restored) throw new Error(`${NOT_A_WORK}:${profileFile(bytes).format.ext}`);
  if (restored) bytes = restored.bytes.slice();
  if (bytes.length > MAX_BYTES) throw new Error(TOO_LARGE);
  const profile = profileFile(bytes);
  file = { bytes, profile };
  return {
    size: profile.size,
    format: profile.format,
    sha256: await sha256(bytes),
    distinct: profile.distinct,
    density: profile.density,
    sections: profile.sections.map(({ start, end, texture }) => ({ start, end, texture })),
    entries: profile.entries ? profile.entries.filter((e) => !e.dir).length : null,
    lines: profile.textInfo?.lines ?? null,
    restored,
    catalog: CATALOG,
  };
}

async function render(req: RenderRequest, progress: (value: number) => void): Promise<[Work, Transferable[]]> {
  if (!file) throw new Error('No file loaded');
  const author = findAuthor(req.author);
  const input = { ...file, style: req.style };
  await author[req.medium]?.prepare?.(req.style);
  switch (req.medium) {
    case 'music': {
      if (!author.music) throw new Error(`${author.name} does not write music`);
      const score = author.music.read(input);
      // Recorded instruments the score asks for; each is fetched once and kept for later renders.
      const { loadAvailable } = await import('../render/audio/bank.ts');
      const { bank, missing } = await loadAvailable(score.tracks.flatMap((t) => (t.patch.sampled && t.notes.length ? [t.patch.sampled] : [])));
      const wav = encodeWav(renderScore(score, progress, bank));
      const midi = encodeMidi(score);
      return [{ medium: 'music', score, seconds: scoreSeconds(score), wav, midi, missing }, [wav, midi.buffer]];
    }
    case 'image': {
      if (!author.image) throw new Error(`${author.name} does not draw`);
      const artwork = author.image.read(input);
      return [{ medium: 'image', artwork }, artwork.kind === 'raster' ? [artwork.pixels.buffer] : []];
    }
    case 'text': {
      if (!author.text) throw new Error(`${author.name} does not write text`);
      if (file.bytes.length > MAX_TEXT_BYTES) throw new Error(TOO_LONG);
      const piece = author.text.read(input);
      const plain = new Blob([plainText(piece)], { type: 'text/plain;charset=utf-8' });
      const chars = piece.paragraphs.reduce((n, p) => n + p.length, piece.title.length);
      const shown = { ...piece, paragraphs: piece.paragraphs.slice(0, TEXT_PREVIEW) };
      return [{ medium: 'text', piece: shown, paragraphs: piece.paragraphs.length, chars, plain }, []];
    }
  }
}

self.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  const { id } = data;
  try {
    if (data.type === 'load') {
      post({ id, type: 'loaded', summary: await load(data.file, !!data.restore, !!data.plain) });
    } else {
      let last = -1;
      const [work, transfer] = await render(data, (value) => {
        // Throttle to whole percents.
        const pct = Math.floor(value * 100);
        if (pct !== last) post({ id, type: 'progress', value: (last = pct) / 100 });
      });
      post({ id, type: 'done', work }, transfer);
    }
  } catch (err) {
    post({ id, type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
