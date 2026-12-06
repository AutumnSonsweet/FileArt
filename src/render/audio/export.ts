import type { Score } from '../../core/types.ts';
import type { Audio } from './render.ts';

/** 16-bit stereo PCM WAV. */
export function encodeWav({ left, right, sampleRate }: Audio): ArrayBuffer {
  const frames = left.length;
  const data = frames * 4;
  const out = new ArrayBuffer(44 + data);
  const view = new DataView(out);
  const text = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + data, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, data, true);
  const pcm = new Int16Array(out, 44, frames * 2);
  for (let i = 0; i < frames; i++) {
    pcm[2 * i] = Math.round(Math.max(-1, Math.min(1, left[i])) * 32767);
    pcm[2 * i + 1] = Math.round(Math.max(-1, Math.min(1, right[i])) * 32767);
  }
  return out;
}

const PPQ = 480;
const GM_DRUMS = 9;

function vlq(n: number): number[] {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
}

function chunk(type: string, body: number[]): number[] {
  const len = body.length;
  return [...[...type].map((c) => c.charCodeAt(0)), len >>> 24, (len >>> 16) & 255, (len >>> 8) & 255, len & 255, ...body];
}

/** Standard MIDI File, format 1: a tempo track plus one track per score track. */
export function encodeMidi(score: Score): Uint8Array {
  const tempo = Math.round(60_000_000 / score.bpm);
  const [num, den] = score.meter;
  // Compound meters click on the dotted quarter (36 MIDI clocks), simple ones on the beat.
  const click = den === 8 && num % 3 === 0 ? 36 : 24 * (4 / den);
  const conductor = [
    0, 0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255,
    0, 0xff, 0x58, 4, num, Math.round(Math.log2(den)), click, 8,
    0, 0xff, 0x2f, 0,
  ];
  const tracks = [chunk('MTrk', conductor)];
  const melodic = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
  let next = 0;
  for (const track of score.tracks) {
    const drums = track.patch.wave === 'kit';
    const ch = drums ? GM_DRUMS : melodic[next++ % melodic.length];
    const events: Array<[tick: number, order: number, bytes: number[]]> = [];
    const name = [...new TextEncoder().encode(track.name.en)];
    events.push([0, 0, [0xff, 0x03, ...vlq(name.length), ...name]]);
    if (!drums) events.push([0, 1, [0xc0 | ch, (track.patch.gm ?? 0) & 0x7f]]);
    for (const n of track.notes) {
      const on = Math.max(0, Math.round(n.time * PPQ));
      const off = Math.max(on + 1, Math.round((n.time + n.dur) * PPQ));
      const key = Math.max(0, Math.min(127, Math.round(n.pitch)));
      const vel = Math.max(1, Math.min(127, Math.round(n.vel * 127)));
      events.push([on, 3, [0x90 | ch, key, vel]], [off, 2, [0x80 | ch, key, 0]]);
    }
    events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const body: number[] = [];
    let last = 0;
    for (const [tick, , bytes] of events) {
      body.push(...vlq(tick - last), ...bytes);
      last = tick;
    }
    body.push(0, 0xff, 0x2f, 0);
    tracks.push(chunk('MTrk', body));
  }
  const header = chunk('MThd', [0, 1, (tracks.length >> 8) & 255, tracks.length & 255, PPQ >> 8, PPQ & 255]);
  return Uint8Array.from([...header, ...tracks.flat()]);
}
