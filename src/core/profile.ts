import { clamp } from './dmath.ts';
import { detectFormat } from './format.ts';
import type { FileProfile, Run, Section, Texture, Window } from './types.ts';
import { readZipEntries } from './zip.ts';

export const MAX_WINDOWS = 256;
const MIN_WINDOW = 16;
const MAX_SECTIONS = 24;

const PRINTABLE = new Uint8Array(256);
for (let b = 0x20; b < 0x7f; b++) PRINTABLE[b] = 1;
PRINTABLE[0x09] = PRINTABLE[0x0a] = PRINTABLE[0x0d] = 1;

/** Continuation bytes that follow a UTF-8 lead byte, or 0 when the byte cannot lead. */
const UTF8_TAIL = new Uint8Array(256);
for (let b = 0xc2; b <= 0xdf; b++) UTF8_TAIL[b] = 1;
for (let b = 0xe0; b <= 0xef; b++) UTF8_TAIL[b] = 2;
for (let b = 0xf0; b <= 0xf4; b++) UTF8_TAIL[b] = 3;

export function windowCount(size: number): number {
  return size === 0 ? 0 : Math.min(MAX_WINDOWS, Math.ceil(size / MIN_WINDOW));
}

/** Byte variety (Gini-Simpson) relative to its expected value for random bytes. */
export function densityOf(counts: Uint32Array, n: number): number {
  if (n < 2) return 0;
  let sq = 0;
  for (let k = 0; k < 256; k++) sq += counts[k] * counts[k];
  const variety = 1 - sq / (n * n);
  const expected = 1 - 1 / n - (n - 1) / (256 * n);
  return clamp(variety / expected, 0, 1);
}

function classify(n: number, modeShare: number, text: number, zero: number, density: number): Texture {
  if (modeShare >= 0.9) return 'void';
  if (text >= 0.85) return 'text';
  if (zero >= 0.5) return 'sparse';
  // Random bytes sit within a few 1/n of full density; code and tables fall well below.
  if (density >= 1 - Math.min(0.18, 3 / n) && text < 0.7) return 'dense';
  return 'structured';
}

function measureWindow(bytes: Uint8Array, start: number, end: number, counts: Uint32Array): Window {
  counts.fill(0);
  let text = 0;
  for (let i = start; i < end; ) {
    const b = bytes[i];
    if (b < 0x80) {
      counts[b]++;
      text += PRINTABLE[b];
      i++;
      continue;
    }
    const tail = UTF8_TAIL[b];
    let ok = tail > 0 && i + tail < bytes.length;
    for (let k = 1; ok && k <= tail; k++) ok = (bytes[i + k] & 0xc0) === 0x80;
    const stop = ok ? Math.min(end, i + tail + 1) : i + 1;
    for (let j = i; j < stop; j++) counts[bytes[j]]++;
    if (ok) text += stop - i;
    i = stop;
  }
  const n = end - start;
  let mode = 0;
  for (let k = 1; k < 256; k++) if (counts[k] > counts[mode]) mode = k;
  const density = densityOf(counts, n);
  const modeShare = counts[mode] / n;
  const zero = counts[0] / n;
  text /= n;
  return { start, end, texture: classify(n, modeShare, text, zero, density), density, text, zero, mode, modeShare };
}

function buildSections(windows: Window[]): Section[] {
  // A lone window that disagrees with both neighbours is a statistical blip, not a section.
  const textures = windows.map((w, i) => {
    const prev = windows[i - 1]?.texture;
    return prev && prev === windows[i + 1]?.texture && prev !== w.texture ? prev : w.texture;
  });
  const runs: Array<{ first: number; last: number; texture: Texture }> = [];
  textures.forEach((texture, i) => {
    const prev = runs[runs.length - 1];
    if (prev && prev.texture === texture) prev.last = i + 1;
    else runs.push({ first: i, last: i + 1, texture });
  });

  const bytesOf = (r: (typeof runs)[number]) => windows[r.last - 1].end - windows[r.first].start;
  while (runs.length > MAX_SECTIONS) {
    let shortest = 0;
    for (let i = 1; i < runs.length; i++) if (bytesOf(runs[i]) < bytesOf(runs[shortest])) shortest = i;
    const left = runs[shortest - 1];
    const right = runs[shortest + 1];
    const into = !right || (left && bytesOf(left) >= bytesOf(right)) ? shortest - 1 : shortest + 1;
    const a = Math.min(into, shortest);
    const merged = { first: runs[a].first, last: runs[a + 1].last, texture: runs[into].texture };
    runs.splice(a, 2, merged);
    // Merging can bring two runs of the same texture together.
    for (const j of [a - 1, a]) {
      if (j >= 0 && j + 1 < runs.length && runs[j].texture === runs[j + 1].texture) {
        runs.splice(j, 2, { first: runs[j].first, last: runs[j + 1].last, texture: runs[j].texture });
      }
    }
  }

  const motifs = new Map<Texture, number>();
  return runs.map(({ first, last, texture }) => {
    let density = 0;
    let text = 0;
    let zero = 0;
    const start = windows[first].start;
    const end = windows[last - 1].end;
    for (let i = first; i < last; i++) {
      const w = windows[i];
      const share = (w.end - w.start) / (end - start);
      density += w.density * share;
      text += w.text * share;
      zero += w.zero * share;
    }
    if (!motifs.has(texture)) motifs.set(texture, motifs.size);
    return { start, end, texture, motif: motifs.get(texture)!, density, text, zero, windows: [first, last] };
  });
}

function longestRun(bytes: Uint8Array): Run {
  let best: Run = { byte: 0, start: 0, length: 0 };
  let start = 0;
  for (let i = 1; i <= bytes.length; i++) {
    if (i === bytes.length || bytes[i] !== bytes[start]) {
      if (i - start > best.length) best = { byte: bytes[start], start, length: i - start };
      start = i;
    }
  }
  return best;
}

function textInfo(bytes: Uint8Array): { lines: number; cjk: number } {
  let lines = bytes.length > 0 ? 1 : 0;
  for (let i = 0; i < bytes.length; i++) if (bytes[i] === 0x0a) lines++;
  const sample = new TextDecoder().decode(bytes.subarray(0, 1 << 20));
  let cjk = 0;
  let visible = 0;
  for (const ch of sample) {
    const c = ch.codePointAt(0)!;
    if (c <= 0x20) continue;
    visible++;
    if ((c >= 0x3400 && c <= 0x9fff) || (c >= 0xf900 && c <= 0xfaff)) cjk++;
  }
  return { lines, cjk: visible ? cjk / visible : 0 };
}

/** Read a file once into the shared profile every author receives. */
export function profileFile(bytes: Uint8Array): FileProfile {
  const size = bytes.length;
  const histogram = new Uint32Array(256);
  const counts = new Uint32Array(256);
  const windows: Window[] = [];
  const nw = windowCount(size);
  let textBytes = 0;
  for (let w = 0; w < nw; w++) {
    const start = Math.floor((w * size) / nw);
    const end = Math.floor(((w + 1) * size) / nw);
    const win = measureWindow(bytes, start, end, counts);
    for (let k = 0; k < 256; k++) histogram[k] += counts[k];
    textBytes += win.text * (end - start);
    windows.push(win);
  }

  let dominant = 0;
  let distinct = 0;
  for (let k = 0; k < 256; k++) {
    if (histogram[k] > histogram[dominant]) dominant = k;
    if (histogram[k] > 0) distinct++;
  }
  const text = size ? textBytes / size : 0;
  const entries = bytes[0] === 0x50 && bytes[1] === 0x4b ? readZipEntries(bytes) : null;
  const format = detectFormat(bytes, text, entries);

  return {
    size,
    format,
    histogram,
    distinct,
    dominant,
    density: densityOf(histogram, size),
    text,
    zero: size ? histogram[0] / size : 0,
    longestRun: longestRun(bytes),
    windows,
    sections: nw ? buildSections(windows) : [],
    entries,
    textInfo: format.family === 'text' ? textInfo(bytes) : null,
  };
}
