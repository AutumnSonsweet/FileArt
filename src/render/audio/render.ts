import { mix } from '../../core/rng.ts';
import type { Instrument, Score } from '../../core/types.ts';
import type { Bank } from './bank.ts';
import { crackle, echo, lowpass, master, reverb, wobble } from './effects.ts';
import { cos, sin } from './math.ts';
import { Scratch, SR, renderVoice } from './voices.ts';

export interface Audio {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

const TAIL_SECONDS = 3;

export function scoreSeconds(score: Score): number {
  const notes = (score.beats * 60) / score.bpm;
  return score.audio ? Math.max(notes, score.audio.samples.length / score.audio.rate) : notes;
}

/** The recorded instruments a score asks for, to pass to `loadBank`. */
export function scoreInstruments(score: Score): Instrument[] {
  const found = new Set<Instrument>();
  for (const t of score.tracks) if (t.patch.sampled && t.notes.length) found.add(t.patch.sampled);
  return [...found];
}

/**
 * Render a score to normalized stereo PCM. `progress` receives 0..1. Patches that ask for a
 * recorded instrument play it when `bank` holds it, and their synthesizer patch otherwise.
 */
export function renderScore(score: Score, progress?: (done: number) => void, bank?: Bank): Audio {
  const spb = 60 / score.bpm;
  const frames = Math.ceil((scoreSeconds(score) + TAIL_SECONDS) * SR);
  const L = new Float32Array(frames);
  const R = new Float32Array(frames);
  const verb = new Float32Array(frames);
  const echoes = score.echo.feedback > 0 && score.tracks.some((t) => t.echo > 0 && t.notes.length);
  const delay = echoes ? new Float32Array(frames) : null;
  const scratch = new Scratch();

  const total = score.tracks.reduce((n, t) => n + t.notes.length, 0) || 1;
  let done = 0;
  score.tracks.forEach((track, ti) => {
    const angle = ((Math.max(-1, Math.min(1, track.pan)) + 1) * Math.PI) / 4;
    const gl = cos(angle) * track.gain;
    const gr = sin(angle) * track.gain;
    const gv = track.gain * track.reverb;
    const ge = delay ? track.gain * track.echo : 0;
    track.notes.forEach((note, ni) => {
      const start = Math.round(note.time * spb * SR);
      if (start >= frames) return;
      const len = renderVoice(scratch, track.patch, note.pitch, note.dur * spb, note.vel, mix(ti, ni, note.pitch), note.slide ?? 0, bank);
      const buf = scratch.buf;
      const end = Math.min(frames, start + len);
      const v = note.vel;
      const l = v * gl;
      const r = v * gr;
      const s = v * gv;
      if (ge) {
        const e = v * ge;
        for (let i = start, j = 0; i < end; i++, j++) {
          const x = buf[j];
          L[i] += x * l;
          R[i] += x * r;
          verb[i] += x * s;
          delay![i] += x * e;
        }
      } else {
        for (let i = start, j = 0; i < end; i++, j++) {
          const x = buf[j];
          L[i] += x * l;
          R[i] += x * r;
          verb[i] += x * s;
        }
      }
      if (progress && ++done % 256 === 0) progress((0.7 * done) / total);
    });
  });

  if (score.audio) mixAudio(score.audio, L, R);

  progress?.(0.7);
  if (delay) echo(delay, L, R, verb, score.echo.beats * spb, score.echo.feedback);
  progress?.(0.75);
  reverb(verb, L, R, score.reverb.size, score.reverb.damp);
  progress?.(0.92);
  if (score.master.lowpass) {
    lowpass(L, score.master.lowpass);
    lowpass(R, score.master.lowpass);
  }
  if (score.master.wobble) wobble(L, R, score.master.wobble);
  if (score.master.crackle) crackle(L, R, score.master.crackle, 7);
  master(L, R, score.master.drive ?? 0);
  progress?.(1);
  return { left: L, right: R, sampleRate: SR };
}

/** Add pre-rendered mono audio to both channels, resampled linearly to the output rate. */
function mixAudio(audio: NonNullable<Score['audio']>, L: Float32Array, R: Float32Array): void {
  const { rate, samples } = audio;
  const step = rate / SR;
  const end = Math.min(L.length, Math.floor((samples.length - 1) / step) + 1);
  for (let i = 0; i < end; i++) {
    const at = i * step;
    const j = Math.floor(at);
    const x = samples[j] + (samples[Math.min(j + 1, samples.length - 1)] - samples[j]) * (at - j);
    L[i] += x;
    R[i] += x;
  }
}
