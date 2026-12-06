/**
 * A WAV saved again as FLAC, which loses nothing, turned back into the 16-bit WAV it was. The
 * browser decodes FLAC only on the page (Web Audio is not in workers), at the file's own rate so
 * nothing is resampled, and hands back floats that toPcm16 turns into the integers they were.
 */

/**
 * Decoded samples as the 16-bit integers they came from. A sample v comes back as v / 32768,
 * except that Chromium divides the positive ones by 32767, which moves every sample above 16383
 * to the next integer if it is read the plain way. The positive samples say which was used: they
 * are all multiples of 1 / 32768 only when 32768 was the divisor. (A positive sample within 32 of
 * full scale reads the same either way, so one alone cannot tell; music has quieter ones too.)
 */
export function toPcm16(data: readonly Float32Array[]): Int16Array {
  const frames = data[0]?.length ?? 0;
  let up = 32768;
  search: for (const channel of data) {
    for (let i = 0; i < frames; i++) {
      const x = channel[i] * 32768;
      if (x > 0 && x !== Math.round(x)) {
        up = 32767;
        break search;
      }
    }
  }
  const out = new Int16Array(frames * data.length);
  for (let i = 0, at = 0; i < frames; i++) {
    for (const channel of data) {
      const v = channel[i];
      out[at++] = Math.max(-32768, Math.min(32767, Math.round(v * (v > 0 ? up : 32768))));
    }
  }
  return out;
}

export function isFlac(head: Uint8Array): boolean {
  return head.length >= 4 && head[0] === 0x66 && head[1] === 0x4c && head[2] === 0x61 && head[3] === 0x43;
}

/** Sample rate from the STREAMINFO block, which the format puts first. */
function rateOf(b: Uint8Array): number {
  // "fLaC", a 4-byte block header, then STREAMINFO: 10 bytes, then 20 bits of sample rate.
  if (b.length < 21 || (b[4] & 0x7f) !== 0) return 0;
  return (b[18] << 12) | (b[19] << 4) | (b[20] >> 4);
}

export async function flacToWav(file: Blob): Promise<Blob | null> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const rate = rateOf(bytes);
  if (!rate || typeof OfflineAudioContext !== 'function') return null;
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(bytes.buffer);
  } catch {
    return null;
  }
  const channels = audio.numberOfChannels;
  const frames = audio.length;
  const samples = toPcm16(Array.from({ length: channels }, (_, c) => audio.getChannelData(c)));
  const out = new ArrayBuffer(44 + frames * channels * 2);
  const view = new DataView(out);
  const text = (at: number, s: string) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, out.byteLength - 8, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, frames * channels * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i], true);
  return new Blob([out], { type: 'audio/wav' });
}
