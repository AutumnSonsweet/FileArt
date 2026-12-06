/**
 * Chiptunomatic by Nauja (AGPL-3.0), run through its official WebAssembly build. Nothing of it is
 * bundled with FileArt: the engine and its loader sit in public/local/chiptunomatic/, which is
 * kept out of git, and these styles appear only in local builds made with VITE_FILEART_LOCAL=1.
 * They never appear in tests or in Node scripts, which cannot load the engine.
 *
 * The engine names a song from the file name; FileArt's readers see only the bytes, so the name
 * given is the file's SHA-256 in hex. The bytes go in 4096 at a time, as in the original's worker.
 */

import type { FileProfile, Localized, Score } from '../../core/types.ts';
import { offsetLabel, sectionParts, soundScore } from './audio.ts';
import { hex, sha256 } from './sha256.ts';

interface MetadataView {
  readonly bpm: number;
  readonly rootSemitone: number;
  readonly chordDescription: string;
  free(): void;
}

interface Synthesizer {
  consumeBytes(data: Uint8Array): Uint8Array;
  free(): void;
}

interface Engine {
  default(options: { module_or_path: string }): Promise<unknown>;
  chiptuneSampleRate(): number;
  createSongMetadataFromStringWithMode(name: string, length: bigint, mode: string): MetadataView;
  IncrementalSynthesizer: { withMetadata(meta: MetadataView): Synthesizer };
}

/** Whether this build offers the local-only styles. */
export const LOCAL = import.meta.env?.VITE_FILEART_LOCAL === '1' && import.meta.env?.MODE !== 'test';

export const MODES: ReadonlyArray<{ mode: string; id: string; name: Localized }> = [
  { mode: 'chiptune', id: 'chiptunomatic-chip', name: { zh: 'Chiptunomatic 芯片', en: 'Chiptunomatic chip' } },
  { mode: 'lofi', id: 'chiptunomatic-lofi', name: { zh: 'Chiptunomatic Lo-fi', en: 'Chiptunomatic lo-fi' } },
];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const CHUNK = 4096;
/** The engine stops by itself after about two minutes; this only guards against surprises. */
const MAX_SECONDS = 300;

let engine: Engine | null = null;
let loading: Promise<Engine> | null = null;

/** Where public/local/chiptunomatic/ is served: the server root in development, beside assets/ in a build. */
function localUrl(file: string): string {
  const dir = 'local/chiptunomatic/';
  if (import.meta.env.DEV) return new URL(import.meta.env.BASE_URL + dir + file, self.location.origin).href;
  return new URL('../' + dir + file, import.meta.url).href;
}

export function prepareChiptunomatic(): Promise<Engine> {
  if (engine) return Promise.resolve(engine);
  loading ??= (async () => {
    const mod = (await import(/* @vite-ignore */ localUrl('chiptunomatic_wasm.js'))) as Engine;
    await mod.default({ module_or_path: localUrl('chiptunomatic_wasm_bg.wasm') });
    return (engine = mod);
  })().catch((err: unknown) => {
    loading = null;
    throw new Error(`Chiptunomatic is not available in this build: ${err instanceof Error ? err.message : String(err)}`);
  });
  return loading;
}

export function chiptunomatic(bytes: Uint8Array, profile: FileProfile, style: string): Score {
  if (!engine) throw new Error('Chiptunomatic is not loaded');
  const mode = MODES.find((m) => m.id === style)?.mode ?? 'chiptune';
  const rate = engine.chiptuneSampleRate();
  if (bytes.length === 0) {
    // The engine refuses an empty file; play a second of silence instead.
    return soundScore({ rate, samples: new Float32Array(rate), bpm: 120, key: { zh: '空文件', en: 'Empty file' }, map: [[0, 0]], parts: [{ seconds: 0, label: offsetLabel(0) }] });
  }
  const meta = engine.createSongMetadataFromStringWithMode(hex(sha256(bytes)), BigInt(bytes.length), mode);
  const synth = engine.IncrementalSynthesizer.withMetadata(meta);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (let at = 0; at < bytes.length && total < MAX_SECONDS * rate * 2; at += CHUNK) {
      const pcm = synth.consumeBytes(bytes.subarray(at, at + CHUNK));
      chunks.push(pcm);
      total += pcm.length;
    }
  } finally {
    synth.free();
  }
  const bpm = meta.bpm;
  // The engine describes the chords it plays, such as "A# – C# – G# – D#"; that names the key well enough.
  const key = meta.chordDescription || (NOTE_NAMES[meta.rootSemitone] ?? '?');
  meta.free();

  // Little-endian 16-bit mono PCM to floats.
  const samples = new Float32Array(Math.min(total >> 1, MAX_SECONDS * rate));
  let k = 0;
  for (const c of chunks) {
    const view = new DataView(c.buffer, c.byteOffset, c.byteLength);
    for (let i = 0; i + 1 < c.length && k < samples.length; i += 2) samples[k++] = view.getInt16(i, true) / 32768;
  }
  const seconds = Math.max(samples.length / rate, 1 / rate);
  return soundScore({
    rate,
    samples,
    bpm: Math.min(239, Math.max(31, bpm)),
    key: { zh: key, en: key },
    map: [[0, 0], [seconds, bytes.length]],
    parts: sectionParts(profile, seconds),
  });
}
