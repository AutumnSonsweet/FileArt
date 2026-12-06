/*!
 * Port of Fractal-Hash's sound, src/audio/sonify.ts (https://github.com/tyrenker/fractal-hash,
 * commit abbf4ea).
 *
 * MIT License
 *
 * Copyright (c) 2026 Fractal-Hash Contributors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/**
 * sonifyHash() with its defaults (3 seconds at 44.1 kHz) on the file's SHA-256, sample for
 * sample, except that Math.sin is dsin and Math.pow(2, n / 12) comes from a table. The notes it
 * plays are also listed as a silent track, so the piano roll shows the melody.
 */

import { PI, dsin } from '../../core/dmath.ts';
import type { FileProfile, Localized, Score, Track } from '../../core/types.ts';
import { soundScore } from './audio.ts';
import { sha256 } from './sha256.ts';

const DURATION = 3;
const RATE = 44100;

const SCALES: number[][] = [
  [0, 2, 4, 7, 9], // pentatonic
  [0, 2, 4, 5, 7, 9, 11], // major
  [0, 2, 3, 5, 7, 8, 10], // natural minor
  [0, 2, 3, 5, 7, 8, 11], // harmonic minor
  [0, 2, 4, 6, 8, 10], // whole tone
  [0, 3, 5, 6, 7, 10], // blues
];

const SCALE_NAMES: Localized[] = [
  { zh: '五声', en: 'pentatonic' },
  { zh: '大调', en: 'major' },
  { zh: '自然小调', en: 'natural minor' },
  { zh: '和声小调', en: 'harmonic minor' },
  { zh: '全音阶', en: 'whole tone' },
  { zh: '布鲁斯', en: 'blues' },
];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

type Waveform = 'sine' | 'square' | 'sawtooth' | 'triangle';
const WAVEFORMS: Waveform[] = ['sine', 'square', 'sawtooth', 'triangle'];

interface Envelope {
  attack: number;
  sustain: number;
  release: number;
}

/** 2^(i/12) for i = 0..11. */
const SEMITONES = [
  1, 1.0594630943592953, 1.122462048309373, 1.189207115002721, 1.2599210498948732, 1.3348398541700344,
  1.4142135623730951, 1.4983070768766815, 1.5874010519681994, 1.681792830507429, 1.7817974362806785, 1.8877486253633868,
];

function midiToFreq(midi: number): number {
  const n = midi - 69;
  const octave = Math.floor(n / 12);
  return 440 * SEMITONES[n - octave * 12] * 2 ** octave;
}

function envelope(t: number, duration: number, env: Envelope): number {
  if (t < env.attack) return t / env.attack;
  const releaseStart = duration - env.release;
  if (t > releaseStart) return Math.max(0, env.sustain * (1 - (t - releaseStart) / env.release));
  return env.sustain;
}

/** Add a tone into `out` from sample `start`, as generateTone() and the mixing loop do. */
function addTone(out: Float32Array, start: number, freq: number, duration: number, wave: Waveform, env: Envelope, volume: number): void {
  // generateTone() fills its own Float32Array, so each sample is rounded to 32 bits before mixing.
  const tone = new Float32Array(Math.floor(duration * RATE));
  for (let i = 0; i < tone.length; i++) {
    const t = i / RATE;
    const amp = envelope(t, duration, env) * volume;
    const phase = 2 * PI * freq * t;
    if (wave === 'sine') tone[i] = amp * dsin(phase);
    else if (wave === 'square') tone[i] = amp * (dsin(phase) >= 0 ? 1 : -1) * 0.5;
    else if (wave === 'sawtooth') tone[i] = amp * (2 * ((freq * t) % 1) - 1) * 0.5;
    else tone[i] = amp * (4 * Math.abs(((freq * t) % 1) - 0.5) - 1) * 0.5;
  }
  for (let s = 0; s < tone.length && start + s < out.length; s++) out[start + s] += tone[s];
}

const uint16 = (b: Uint8Array, at: number) => ((b[at] << 8) | b[at + 1]) >>> 0;

function musicParams(bytes: Uint8Array) {
  const scaleIdx = uint16(bytes, 0) % SCALES.length;
  const scale = SCALES[scaleIdx];
  const rootMidi = 48 + (uint16(bytes, 2) % 25);
  const tempo = 60 + (uint16(bytes, 4) % 121);
  const m = [bytes[6] % scale.length, bytes[7] % scale.length, bytes[8] % scale.length];
  const melody = [...m, m[1], (m[0] + 1) % scale.length, m[2], (m[1] + 2) % scale.length, m[0]];
  const rhythm = [
    1 + (bytes[9] & 3), 1 + ((bytes[9] >> 2) & 3), 1 + ((bytes[9] >> 4) & 3), 1 + ((bytes[9] >> 6) & 3),
    1 + (bytes[10] & 3), 1 + ((bytes[10] >> 2) & 3), 1 + ((bytes[10] >> 4) & 3), 1 + ((bytes[10] >> 6) & 3),
  ];
  const waveform = WAVEFORMS[uint16(bytes, 11) % WAVEFORMS.length];
  const delayTime = 0.05 + (bytes[13] / 255) * 0.35;
  const wetMix = 0.1 + (bytes[14] / 255) * 0.5;
  const chord: number[] = [];
  if (bytes[15] > 85) chord.push(scale[2 % scale.length]);
  if (bytes[16] > 85) chord.push(scale[4 % scale.length]);
  if (bytes[17] > 170) chord.push(scale[(scale.length - 1) % scale.length]);
  const env: Envelope = {
    attack: 0.01 + (bytes[18] / 255) * 0.15,
    release: 0.05 + (bytes[19] / 255) * 0.3,
    sustain: 0.5 + ((bytes[18] ^ bytes[19]) / 255) * 0.5,
  };
  return { scaleIdx, scale, rootMidi, tempo, melody, rhythm, waveform, delayTime, wetMix, chord, env };
}

export function fractalSound(bytes: Uint8Array, profile: FileProfile): Score {
  const p = musicParams(sha256(bytes));
  const total = Math.floor(DURATION * RATE);
  const mixed = new Float32Array(total);
  const beat = 60 / p.tempo;
  const notes: Track['notes'] = [];
  let now = 0;
  for (let n = 0; n < p.melody.length && now < DURATION; n++) {
    const midi = p.rootMidi + p.scale[p.melody[n] % p.scale.length];
    const dur = Math.min(beat * p.rhythm[n % p.rhythm.length], DURATION - now);
    if (dur <= 0) break;
    const start = Math.floor(now * RATE);
    addTone(mixed, start, midiToFreq(midi), dur, p.waveform, p.env, 0.3);
    notes.push({ time: now / beat, dur: dur / beat, pitch: midi, vel: 0.8 });
    for (const interval of p.chord) {
      addTone(mixed, start, midiToFreq(midi + interval), dur, p.waveform, p.env, 0.15);
      notes.push({ time: now / beat, dur: dur / beat, pitch: midi + interval, vel: 0.4 });
    }
    now += dur;
  }

  // Feedback delay, then bring peaks above 0.95 down to 0.9.
  const delay = Math.floor(p.delayTime * RATE);
  const out = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    out[i] = mixed[i];
    if (i >= delay) out[i] += out[i - delay] * p.wetMix * 0.3;
  }
  let peak = 0;
  for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0.95) {
    const k = 0.9 / peak;
    for (let i = 0; i < total; i++) out[i] *= k;
  }

  const root = NOTE_NAMES[p.rootMidi % 12];
  const scaleName = SCALE_NAMES[p.scaleIdx];
  const wave = { sine: '正弦波', square: '方波', sawtooth: '锯齿波', triangle: '三角波' }[p.waveform];
  return soundScore({
    rate: RATE,
    samples: out,
    bpm: p.tempo,
    key: { zh: `${root} ${scaleName.zh}`, en: `${root} ${scaleName.en}` },
    map: [[0, 0], [DURATION, profile.size]],
    parts: [{ seconds: 0, label: { zh: `SHA-256，${wave}`, en: `SHA-256, ${p.waveform} wave` } }],
    tracks: [
      {
        name: { zh: '旋律', en: 'Melody' },
        patch: { wave: 'sine', gm: { sine: 79, square: 80, sawtooth: 81, triangle: 79 }[p.waveform] },
        notes,
        gain: 0,
        pan: 0,
        reverb: 0,
        echo: 0,
      },
    ],
  });
}
