import { describe, expect, it } from 'vitest';
import { music } from '../src/authors/fileart/music/index.ts';
import { profileFile } from '../src/core/profile.ts';
import { Rng } from '../src/core/rng.ts';
import type { Instrument, Patch, Score } from '../src/core/types.ts';
import { loadBank, SAMPLED } from '../src/render/audio/bank.ts';
import { type Bits, decode, encode, encodedBytes, FRAME, fitPredictors, frameBytes } from '../src/render/audio/codec.ts';
import { encodeMidi, encodeWav } from '../src/render/audio/export.ts';
import { renderScore, scoreInstruments, scoreSeconds } from '../src/render/audio/render.ts';
import { renderVoice, Scratch, SR } from '../src/render/audio/voices.ts';
import { noise } from '../src/samples.ts';

const bytes = noise(1024, 5);
const profile = profileFile(bytes);

function checkLevels(left: Float32Array, right: Float32Array): void {
  let peak = 0;
  let sum = 0;
  for (const ch of [left, right]) {
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i];
      if (!Number.isFinite(v)) throw new Error(`Sample ${i} is ${v}`);
      peak = Math.max(peak, Math.abs(v));
      sum += v * v;
    }
  }
  const rms = Math.sqrt(sum / (2 * left.length));
  expect(peak).toBeLessThanOrEqual(1);
  expect(peak).toBeGreaterThan(0.3);
  expect(rms).toBeGreaterThan(0.03);
}

describe.each(music.styles.map((s) => s.id))('%s', (style) => {
  const score = music.read({ bytes, profile, style });

  it('renders clean, normalized audio', () => {
    const audio = renderScore(score);
    expect(audio.left.length).toBe(audio.right.length);
    expect(audio.left.length / audio.sampleRate).toBeGreaterThan(scoreSeconds(score));
    checkLevels(audio.left, audio.right);
  });

  it('renders clean, normalized audio with its recorded instruments', async () => {
    const bank = await loadBank(scoreInstruments(score));
    const audio = renderScore(score, undefined, bank);
    checkLevels(audio.left, audio.right);
  });

  it('exports a valid WAV and MIDI', () => {
    const wav = new DataView(encodeWav(renderScore(score)));
    const tag = (o: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => wav.getUint8(o + i)));
    expect(tag(0)).toBe('RIFF');
    expect(tag(8)).toBe('WAVE');
    expect(wav.getUint32(4, true)).toBe(wav.byteLength - 8);
    expect(wav.getUint16(22, true)).toBe(2);

    const midi = encodeMidi(score);
    expect(String.fromCharCode(...midi.slice(0, 4))).toBe('MThd');
    const tracks = (midi[10] << 8) | midi[11];
    expect(tracks).toBe(score.tracks.length + 1);
    let at = 14;
    for (let t = 0; t < tracks; t++) {
      expect(String.fromCharCode(...midi.slice(at, at + 4))).toBe('MTrk');
      const len = ((midi[at + 4] << 24) | (midi[at + 5] << 16) | (midi[at + 6] << 8) | midi[at + 7]) >>> 0;
      at += 8 + len;
    }
    expect(at).toBe(midi.length);
  });
});

/* ------------------------------------------------------------------ codec */

/** A plain reading of the format, written separately from codec.ts to check it. */
function referenceDecode(data: Uint8Array, frames: number, coefs: Int16Array, bits: Bits): Int16Array {
  const out = new Int16Array(frames);
  let h1 = 0;
  let h2 = 0;
  for (let i = 0; i < frames; i++) {
    const f = Math.floor(i / FRAME) * (1 + 2 * bits);
    const k = i % FRAME;
    const head = data[f];
    let r: number;
    if (bits === 4) {
      const byte = data[f + 1 + Math.floor(k / 2)];
      r = k % 2 ? byte & 15 : byte >> 4;
      if (r >= 8) r -= 16;
    } else {
      const g = f + 1 + 3 * Math.floor(k / 8);
      const word = data[g] * 65536 + data[g + 1] * 256 + data[g + 2];
      r = Math.floor(word / 2 ** (21 - 3 * (k % 8))) % 8;
      if (r >= 4) r -= 8;
    }
    const c1 = coefs[2 * (head >> 4)];
    const c2 = coefs[2 * (head >> 4) + 1];
    const s = Math.floor((c1 * h1 + c2 * h2 + 1024) / 2048) + r * 2 ** (head & 15);
    out[i] = Math.max(-32768, Math.min(32767, s));
    h2 = h1;
    h1 = out[i];
  }
  return out;
}

function snr(a: Int16Array, b: Int16Array): number {
  let sig = 0;
  let err = 0;
  for (let i = 0; i < a.length; i++) {
    sig += a[i] * a[i];
    err += (a[i] - b[i]) ** 2;
  }
  return 10 * Math.log10(sig / Math.max(1, err));
}

describe('synthesizer', () => {
  it('slides a plucked string up or down into its note without breaking', () => {
    const scratch = new Scratch();
    for (const slide of [-12, -2, 1, 2, 5, 12]) {
      for (const pitch of [36, 52, 69, 84]) {
        const len = renderVoice(scratch, { wave: 'pluck' }, pitch, 0.6, 0.7, 1, slide);
        for (let i = 0; i < len; i++) if (!Number.isFinite(scratch.buf[i])) throw new Error(`slide ${slide}, pitch ${pitch}: sample ${i} is ${scratch.buf[i]}`);
      }
    }
  });
});

describe('sample codec', () => {
  it.each([3, 4] as const)('decodes %i-bit frames exactly as the format describes', (bits) => {
    const rng = new Rng(bits);
    const frames = 16 * 40 + 5;
    const data = new Uint8Array(encodedBytes(frames, bits));
    for (let i = 0; i < data.length; i++) data[i] = rng.int(256);
    const coefs = new Int16Array(32);
    for (let i = 0; i < 32; i++) coefs[i] = rng.int(8192) - 4096;
    const out = new Int16Array(frames);
    decode(data, frames, coefs, out, 0, bits);
    expect(Array.from(out)).toEqual(Array.from(referenceDecode(data, frames, coefs, bits)));
    expect(data.length).toBe(Math.ceil(frames / FRAME) * frameBytes(bits));
  });

  it.each([[3, 22], [4, 30]] as const)('codes music cleanly in %i bits', (bits, floor) => {
    // A decaying chord with a little noise, like a struck string.
    const rng = new Rng(9);
    const pcm = new Int16Array(24000);
    for (let i = 0; i < pcm.length; i++) {
      const t = i / 24000;
      const v = Math.exp(-2 * t) * (Math.sin(2 * Math.PI * 220 * t) + 0.5 * Math.sin(2 * Math.PI * 330 * t) + 0.25 * Math.sin(2 * Math.PI * 1320 * t));
      pcm[i] = Math.round(12000 * v + 200 * (rng.float() - 0.5));
    }
    const coefs = fitPredictors(pcm);
    const data = encode(pcm, coefs, bits);
    const once = new Int16Array(pcm.length);
    const twice = new Int16Array(pcm.length);
    decode(data, pcm.length, coefs, once, 0, bits);
    decode(data, pcm.length, coefs, twice, 0, bits);
    expect(twice).toEqual(once);
    expect(snr(pcm, once)).toBeGreaterThan(floor);
  });
});

/* ----------------------------------------------------------------- sampler */

/** Frequency of the strongest partial within 60 cents of `f0`, from a Hann-windowed DFT scan. */
function partial(x: Float32Array, start: number, len: number, f0: number): number {
  const power = (cents: number) => {
    const w = (2 * Math.PI * f0 * 2 ** (cents / 1200)) / SR;
    let re = 0;
    let im = 0;
    for (let i = 0; i < len; i++) {
      const v = x[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / len));
      re += v * Math.cos(w * i);
      im += v * Math.sin(w * i);
    }
    return re * re + im * im;
  };
  let best = 0;
  for (let c = -60; c <= 60; c += 4) if (power(c) > power(best)) best = c;
  for (let c = best - 4; c <= best + 4; c += 0.25) if (power(c) > power(best)) best = c;
  return f0 * 2 ** (best / 1200);
}

function cents(f: number, ref: number): number {
  return 1200 * Math.log2(f / ref);
}

function note(patch: Patch, pitch: number, seconds: number, vel: number, bank?: Awaited<ReturnType<typeof loadBank>>): Float32Array {
  const s = new Scratch();
  const len = renderVoice(s, patch, pitch, seconds, vel, 1, 0, bank);
  return s.buf.slice(0, len);
}

function rms(x: Float32Array, a: number, b: number): number {
  let sum = 0;
  for (let i = a; i < b; i++) sum += x[i] * x[i];
  return Math.sqrt(sum / (b - a));
}

describe('sampler', () => {
  it('ships every instrument it lists, each well formed', async () => {
    const bank = await loadBank(SAMPLED);
    expect([...bank.keys()].sort()).toEqual([...SAMPLED].sort());
    for (const set of bank.values()) {
      for (const z of set.zones) {
        expect(z.frames).toBeGreaterThan(z.rate * 0.3);
        expect(z.rate).toBeGreaterThanOrEqual(22050);
        expect(z.rate).toBeLessThanOrEqual(32000);
        expect(Math.abs(z.root - Math.round(z.root))).toBeLessThan(0.5);
      }
      // Every key and velocity finds a zone near its pitch.
      for (let key = 21; key <= 108; key++) {
        for (const vel of [0.05, 0.5, 1]) {
          const z = set.pick(key, vel);
          if (key >= set.low && key <= set.high) expect(Math.abs(z.root - key)).toBeLessThan(3.1);
        }
      }
    }
  });

  it('decodes every zone the same way twice', async () => {
    const bank = await loadBank(['piano']);
    const zone = bank.get('piano')!.pick(60, 0.7);
    const a = zone.samples().slice();
    const set = (await import('../src/render/audio/bank.ts')).SampleSet;
    const { readFile } = await import('node:fs/promises');
    const fresh = new set('piano', new Uint8Array(await readFile(new URL('../public/samples/piano.bin', import.meta.url)))).pick(60, 0.7);
    expect(fresh.samples()).toEqual(a);
  });

  it('plays a piano A4 in tune', async () => {
    const bank = await loadBank(['piano']);
    const x = note({ wave: 'piano', sampled: 'piano' }, 69, 2, 0.7, bank);
    expect(rms(x, 0, SR)).toBeGreaterThan(0.02);
    expect(Math.abs(cents(partial(x, Math.round(0.1 * SR), SR, 440), 440))).toBeLessThan(4);
  });

  it.each([['violin', 69], ['cello', 48], ['flute', 81], ['strings', 64]] as const)('sustains a %s note in tune, through its loop', async (name: Instrument, pitch) => {
    const bank = await loadBank([name]);
    const x = note({ wave: 'saw', sampled: name }, pitch, 4, 0.8, bank);
    const f0 = 440 * 2 ** ((pitch - 69) / 12);
    // Bowed and blown notes waver with vibrato; the average over a second is still in tune.
    expect(Math.abs(cents(partial(x, Math.round(1.5 * SR), SR, f0), f0))).toBeLessThan(8);
    const early = rms(x, Math.round(0.5 * SR), Math.round(1.5 * SR));
    const late = rms(x, Math.round(2.5 * SR), Math.round(3.5 * SR));
    expect(early).toBeGreaterThan(0.02);
    expect(late / early).toBeGreaterThan(0.6);
    expect(late / early).toBeLessThan(1.6);
    // The release ends the note soon after it is let go.
    expect(x.length / SR).toBeLessThan(4 + 1);
  });

  it('keeps a long piano note ringing past its recording, fading', async () => {
    const bank = await loadBank(['piano']);
    const x = note({ wave: 'piano', sampled: 'piano' }, 48, 8, 0.7, bank);
    expect(x.length / SR).toBeGreaterThan(8);
    const a = rms(x, 3 * SR, 4 * SR);
    const b = rms(x, 6 * SR, 7 * SR);
    expect(b).toBeGreaterThan(0);
    expect(b).toBeLessThan(a);
  });

  it('chooses softer recordings for softer notes', async () => {
    const bank = await loadBank(['piano']);
    const set = bank.get('piano')!;
    expect(set.pick(60, 0.2)).not.toBe(set.pick(60, 1));
  });

  it('falls back to the synthesizer without a bank, exactly', () => {
    const score: Score = {
      bpm: 100, beats: 8, key: { zh: 'C', en: 'C' }, meter: [4, 4], reverb: { size: 0.5, damp: 0.5 },
      echo: { beats: 0.5, feedback: 0.3 }, master: {}, map: [[0, 0]], parts: [],
      tracks: [{
        name: { zh: 'p', en: 'p' }, patch: { wave: 'piano' }, gain: 0.8, pan: 0, reverb: 0.3, echo: 0.2,
        notes: [0, 2, 4, 5, 7].map((d, i) => ({ time: i, dur: 1, pitch: 60 + d, vel: 0.7 })),
      }],
    };
    const sampled: Score = { ...score, tracks: [{ ...score.tracks[0], patch: { wave: 'piano', sampled: 'piano' } }] };
    const plain = renderScore(score);
    expect(renderScore(sampled).left).toEqual(plain.left);
    expect(renderScore(sampled, undefined, new Map()).right).toEqual(plain.right);
  });

  it('renders the same samples every time', async () => {
    const bank = await loadBank(['piano', 'violin']);
    const a = note({ wave: 'saw', sampled: 'violin' }, 76, 1.5, 0.5, bank);
    const b = note({ wave: 'saw', sampled: 'violin' }, 76, 1.5, 0.5, bank);
    expect(b).toEqual(a);
    // Slides glide into the note without breaking it.
    const s = new Scratch();
    const len = renderVoice(s, { wave: 'piano', sampled: 'piano' }, 60, 1, 0.6, 1, -2, bank);
    expect(len).toBeGreaterThan(SR);
    for (let i = 0; i < len; i++) expect(Number.isFinite(s.buf[i])).toBe(true);
  });
});

describe('recordings that may not be there', () => {
  it('loads what it can and names the rest', async () => {
    const { loadAvailable } = await import('../src/render/audio/bank.ts');
    const all = await loadAvailable(['piano', 'sine' as never]);
    expect([...all.bank.keys()]).toEqual(['piano']);
    expect(all.missing).toEqual([]);
  });
});
