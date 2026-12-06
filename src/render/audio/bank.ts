/**
 * Recorded instruments. Each lives in public/samples/<instrument>.bin, built by
 * scripts/build-samples.ts, and is fetched only when a score asks for it.
 *
 * File layout, little-endian:
 *   header (16 bytes): "FAS1", u16 zone count, u16 version, u32 data start, u32 file length
 *   zones (96 bytes each):
 *     f32 root pitch (MIDI, fractional: the measured tuning), f32 gain, f32 decay (nepers a
 *     second of recording, applied once a ringing loop starts; 0 for a steady loop), u32 sample
 *     rate, u32 frames, u32 loop start (frames), u32 data offset (bytes from the data start),
 *     u8 lowest key, u8 highest key, u8 top velocity (0..127), u8 flags (1 = loops from loop
 *     start to the last frame, 2 = 3-bit frames rather than 4-bit), i16[32] predictor pairs
 *   data: each zone's frames in FileArt ADPCM (codec.ts)
 */

import type { Instrument } from '../../core/types.ts';
import { type Bits, decode, encodedBytes } from './codec.ts';

export const BANK_MAGIC = 'FAS1';
export const HEADER_BYTES = 16;
export const ZONE_BYTES = 96;

/** The instruments public/samples holds. Any other `Patch.sampled` plays the synth patch. */
export const SAMPLED: readonly Instrument[] = [
  'piano', 'violin', 'viola', 'cello', 'contrabass', 'strings', 'harpsichord', 'harp', 'guitar', 'flute',
  'clarinet', 'oboe', 'marimba',
];

export class Zone {
  readonly root: number;
  readonly gain: number;
  readonly decay: number;
  readonly rate: number;
  readonly frames: number;
  readonly loopStart: number;
  readonly loops: boolean;
  readonly lo: number;
  readonly hi: number;
  readonly velHi: number;
  private readonly bits: Bits;
  private readonly coefs: Int16Array;
  private readonly data: Uint8Array;
  private decoded: Float32Array | null = null;

  constructor(view: DataView, at: number, bytes: Uint8Array, dataStart: number) {
    this.root = view.getFloat32(at, true);
    this.gain = view.getFloat32(at + 4, true);
    this.decay = view.getFloat32(at + 8, true);
    this.rate = view.getUint32(at + 12, true);
    this.frames = view.getUint32(at + 16, true);
    this.loopStart = view.getUint32(at + 20, true);
    const offset = view.getUint32(at + 24, true);
    this.lo = view.getUint8(at + 28);
    this.hi = view.getUint8(at + 29);
    this.velHi = view.getUint8(at + 30);
    const flags = view.getUint8(at + 31);
    this.loops = (flags & 1) !== 0;
    this.bits = flags & 2 ? 3 : 4;
    this.coefs = new Int16Array(32);
    for (let k = 0; k < 32; k++) this.coefs[k] = view.getInt16(at + 32 + 2 * k, true);
    const start = dataStart + offset;
    const end = start + encodedBytes(this.frames, this.bits);
    if (end > bytes.length || this.loopStart >= this.frames) throw new Error('Damaged sample bank');
    this.data = bytes.subarray(start, end);
  }

  /**
   * The zone's samples, scaled to playing level, with one guard sample in front and three
   * behind so an interpolator can read around any position: zeros, or the loop's first samples.
   * Decoded on first use.
   */
  samples(): Float32Array {
    if (this.decoded) return this.decoded;
    const pcm = new Int16Array(this.frames);
    decode(this.data, this.frames, this.coefs, pcm, 0, this.bits);
    const out = new Float32Array(this.frames + 4);
    const g = this.gain;
    for (let i = 0; i < this.frames; i++) out[i + 1] = pcm[i] * g;
    if (this.loops) for (let j = 0; j < 3; j++) out[this.frames + 1 + j] = out[this.loopStart + 1 + j];
    return (this.decoded = out);
  }
}

/** One recorded instrument: its zones and a key-by-velocity lookup. */
export class SampleSet {
  readonly name: Instrument;
  readonly zones: Zone[];
  /** Lowest and highest recorded pitch. */
  readonly low: number;
  readonly high: number;
  /** For each key, a zone for each layer from the softest up, with the layer's top velocity. */
  private readonly keys: Array<Array<{ zone: Zone; velHi: number }>>;

  constructor(name: Instrument, bytes: Uint8Array) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (bytes.length < HEADER_BYTES || magic !== BANK_MAGIC) throw new Error(`Not a sample bank: ${name}`);
    const count = view.getUint16(4, true);
    const dataStart = view.getUint32(8, true);
    if (dataStart !== HEADER_BYTES + count * ZONE_BYTES || view.getUint32(12, true) !== bytes.length) throw new Error(`Damaged sample bank: ${name}`);
    this.name = name;
    this.zones = Array.from({ length: count }, (_, i) => new Zone(view, HEADER_BYTES + i * ZONE_BYTES, bytes, dataStart));
    if (!count) throw new Error(`Empty sample bank: ${name}`);
    this.low = Math.min(...this.zones.map((z) => z.root));
    this.high = Math.max(...this.zones.map((z) => z.root));
    this.keys = Array.from({ length: 128 }, (_, key) => {
      const layers = this.zones.filter((z) => z.lo <= key && key <= z.hi).sort((a, b) => a.velHi - b.velHi);
      // A layer missing notes near this key borrows the nearest recording of another layer
      // rather than stretching its own far from pitch.
      return layers.map((zone) => {
        const far = (z: Zone) => Math.max(0, Math.abs(z.root - key) - MAX_STRETCH);
        let best = zone;
        if (far(zone) > 0) {
          for (const z of this.zones) {
            if (far(z) < far(best) || (far(z) === far(best) && far(z) > 0 && Math.abs(z.velHi - zone.velHi) < Math.abs(best.velHi - zone.velHi))) best = z;
          }
        }
        return { zone: best, velHi: zone.velHi };
      });
    });
  }

  /** The zone for a key (0..127) at a velocity (0..1). */
  pick(key: number, vel: number): Zone {
    const layers = this.keys[Math.max(0, Math.min(127, Math.round(key)))];
    const v = Math.round(Math.max(0, Math.min(1, vel)) * 127);
    for (const entry of layers) if (v <= entry.velHi) return entry.zone;
    return layers[layers.length - 1].zone;
  }
}

export type Bank = ReadonlyMap<Instrument, SampleSet>;

/** Semitones a recording may be shifted before a closer one from another layer is preferred. */
const MAX_STRETCH = 3;

/** Fetches each instrument once per page; a failed fetch is forgotten so it can be retried. */
const cache = new Map<Instrument, Promise<SampleSet>>();

/**
 * This module's own address. Kept in a variable: Vite rewrites `new URL(..., import.meta.url)`
 * written out in full as a bundled asset, and these files are served from public/ instead.
 */
const here = import.meta.url;

async function read(name: Instrument): Promise<Uint8Array> {
  const file = `${name}.bin`;
  if (typeof location === 'undefined') {
    // Node (tests and scripts): read the files straight from public/.
    const fs = 'node:fs/promises';
    const { readFile } = (await import(/* @vite-ignore */ fs)) as typeof import('node:fs/promises');
    return new Uint8Array(await readFile(new URL(`../../../public/samples/${file}`, here)));
  }
  // public/ is served at the base path. The dev server uses an absolute base; a build uses
  // "./", and its worker runs from assets/, one folder below the page.
  const base = import.meta.env?.BASE_URL ?? '/';
  const url = base.startsWith('.') ? new URL(`../samples/${file}`, here) : new URL(`${base}samples/${file}`, location.href);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load the ${name} samples (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

/** Load the recorded instruments among `instruments`; the rest are left to the synthesizer. */
export async function loadBank(instruments: Iterable<Instrument>): Promise<Bank> {
  const wanted = [...new Set(instruments)].filter((name) => SAMPLED.includes(name)).sort();
  const sets = await Promise.all(wanted.map((name) => {
    let set = cache.get(name);
    if (!set) {
      set = read(name).then((bytes) => new SampleSet(name, bytes));
      set.catch(() => cache.delete(name));
      cache.set(name, set);
    }
    return set;
  }));
  return new Map(sets.map((s) => [s.name, s]));
}

/**
 * As loadBank, but an instrument whose recording cannot be fetched is left to the synthesizer
 * and named in `missing`, so a page that has gone offline still plays.
 */
export async function loadAvailable(instruments: Iterable<Instrument>): Promise<{ bank: Bank; missing: Instrument[] }> {
  const wanted = [...new Set(instruments)].filter((name) => SAMPLED.includes(name)).sort();
  const banks = await Promise.all(wanted.map((name) => loadBank([name]).catch(() => null)));
  const bank = new Map(banks.flatMap((b) => (b ? [...b] : [])));
  return { bank, missing: wanted.filter((name) => !bank.has(name)) };
}
