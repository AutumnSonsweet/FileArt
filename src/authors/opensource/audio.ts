/** Wrap sound that a project makes directly into a Score, which the renderer mixes in as is. */

import type { FileProfile, Localized, Score, Track } from '../../core/types.ts';

export interface Sound {
  rate: number;
  samples: Float32Array;
  /** The original's tempo, or a nominal one for sound without a beat. */
  bpm: number;
  key: Localized;
  /** Where in the file each moment comes from, as [seconds, offset], sorted. */
  map: Array<[number, number]>;
  /** Labels on the piano roll. */
  parts: Array<{ seconds: number; label: Localized }>;
  /** Notes to show on the piano roll; give them zero gain when the sound already plays them. */
  tracks?: Track[];
}

export function soundScore(sound: Sound): Score {
  const beat = (seconds: number) => (seconds * sound.bpm) / 60;
  const seconds = sound.samples.length / sound.rate;
  return {
    bpm: sound.bpm,
    beats: Math.max(1, beat(seconds)),
    tracks: sound.tracks ?? [],
    key: sound.key,
    meter: [4, 4],
    reverb: { size: 0, damp: 0 },
    echo: { beats: 0.5, feedback: 0 },
    master: {},
    map: sound.map.map(([s, offset]) => [beat(s), offset]),
    parts: sound.parts.map((p) => ({ beat: beat(p.seconds), label: p.label })),
    audio: { rate: sound.rate, samples: sound.samples },
  };
}

/** A file offset as the roll shows it, such as 0x1F40. */
export function offsetLabel(offset: number): Localized {
  const text = `0x${offset.toString(16).toUpperCase().padStart(4, '0')}`;
  return { zh: text, en: text };
}

/**
 * Roll labels at the start of each section of the file (at most `max`), for sound that runs
 * through the file at an even pace over `seconds`.
 */
export function sectionParts(profile: FileProfile, seconds: number, max = 24): Sound['parts'] {
  const size = Math.max(1, profile.size);
  const starts = profile.sections.map((s) => s.start);
  const step = Math.max(1, Math.ceil(starts.length / max));
  const parts = starts.filter((_, i) => i % step === 0).map((start) => ({ seconds: (start / size) * seconds, label: offsetLabel(start) }));
  return parts.length ? parts : [{ seconds: 0, label: offsetLabel(0) }];
}
