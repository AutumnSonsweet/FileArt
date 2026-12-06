/**
 * Loom song: the cloth of draft.ts, played one bar per pick.
 *
 * The harp is the weft. A bar has eight quavers for the eight shafts, and the harp sounds the
 * ones the pick floats over, low shafts as low notes above the root the warp is holding; the shuttle goes out on one bar and comes
 * back on the next, so the figures rise and then fall. Cello and viola hold the warp: a drone on
 * the root and fifth that moves every four bars. A wooden beater marks each pick, and in a longer
 * cloth a clarinet hums over the work, one long note to two bars.
 *
 * Where the file is empty the loom stops and only the warp sounds. There is no introduction: the
 * first pick is the first bar. The last bar ties off with one rolled chord.
 */

import { L } from '../../core/lang.ts';
import type { Localized, Note, Reader, Score, Texture, Track } from '../../core/types.ts';
import { type Draft, type Pick, SHAFTS, draft, lifted } from './draft.ts';

interface Mode {
  name: Localized;
  /** Semitones of the seven degrees. */
  steps: readonly number[];
  /** Root of the drone in each of eight four-bar groups, as a scale degree. */
  roots: readonly number[];
}

/** Modes whose every degree sits well over a root-and-fifth drone. */
const MODES: readonly Mode[] = [
  { name: L('多利亚调式', 'Dorian'), steps: [0, 2, 3, 5, 7, 9, 10], roots: [0, 0, -1, 0, 3, 0, -1, 0] },
  { name: L('混合利底亚调式', 'Mixolydian'), steps: [0, 2, 4, 5, 7, 9, 10], roots: [0, 0, -1, 0, 3, 0, -1, 0] },
  { name: L('利底亚调式', 'Lydian'), steps: [0, 2, 4, 6, 7, 9, 11], roots: [0, 0, 1, 0, 4, 0, 1, 0] },
  { name: L('大调', 'major'), steps: [0, 2, 4, 5, 7, 9, 11], roots: [0, 0, 3, 0, 4, 0, 3, 0] },
];

const NOTE_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

const BANDS: Record<Texture, Localized> = {
  void: L('素地', 'Bare warp'),
  sparse: L('疏花', 'Scattered figure'),
  text: L('细纹', 'Fine figure'),
  structured: L('回纹', 'Repeating figure'),
  dense: L('满花', 'Full figure'),
};

/** A phrase of eight bars swells towards its fifth bar. */
const SWELL = [0, 0.03, 0.06, 0.09, 0.1, 0.08, 0.05, 0.02];
/** The harp's figures drift up and back over a phrase, so the same shafts never sound quite the same twice. */
const DRIFT = [0, 0, 1, 2, 2, 1, 0, -1];
/** Where the clarinet's line wants to be on each of its eight long notes, as a scale degree. */
const CONTOUR = [4, 5, 7, 5, 6, 7, 9, 7];

const BEAT = 4;

function voices(): Record<'harp' | 'cello' | 'viola' | 'clarinet' | 'beater', Track> {
  return {
    harp: {
      name: L('竖琴（纬）', 'Harp (weft)'),
      patch: { wave: 'pluck', brightness: 0.45, decay: 3, release: 0.8, sampled: 'harp', gm: 46 },
      notes: [], gain: 0.6, pan: -0.25, reverb: 0.36, echo: 0.06,
    },
    cello: {
      name: L('大提琴（经）', 'Cello (warp)'),
      patch: { wave: 'saw', cutoff: 900, resonance: 0.5, filterEnv: 0.4, filterDecay: 0.6, attack: 0.25, decay: 0.8, sustain: 0.85, release: 0.6, vibrato: 0.06, vibratoRate: 4.8, vibratoDelay: 0.6, sampled: 'cello', gm: 42 },
      notes: [], gain: 0.3, pan: 0.2, reverb: 0.34, echo: 0,
    },
    viola: {
      name: L('中提琴（经）', 'Viola (warp)'),
      patch: { wave: 'saw', cutoff: 1300, resonance: 0.5, filterEnv: 0.3, filterDecay: 0.5, attack: 0.3, decay: 0.7, sustain: 0.85, release: 0.6, vibrato: 0.07, vibratoRate: 5, vibratoDelay: 0.6, sampled: 'viola', gm: 41 },
      notes: [], gain: 0.2, pan: 0.38, reverb: 0.38, echo: 0,
    },
    clarinet: {
      name: L('单簧管', 'Clarinet'),
      patch: { wave: 'pulse', duty: 0.5, cutoff: 1500, resonance: 0.3, attack: 0.08, decay: 0.4, sustain: 0.85, release: 0.3, vibrato: 0.05, vibratoRate: 4.6, vibratoDelay: 0.5, sampled: 'clarinet', gm: 71 },
      notes: [], gain: 0.3, pan: -0.05, reverb: 0.42, echo: 0.05,
    },
    beater: {
      name: L('打纬', 'Beater'),
      patch: { wave: 'modal', partials: [[1, 1, 1], [2.4, 0.35, 2.2], [4.1, 0.15, 4]], decay: 0.22, click: 0.45, brightness: 0.3, release: 0.08, gm: 115 },
      notes: [], gain: 0.22, pan: 0.05, reverb: 0.2, echo: 0,
    },
  };
}

export function loomSong(d: Draft): Score {
  const mode = MODES[d.mode];
  const semis = (degree: number) => mode.steps[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7);
  // The tonic between A2 and A♭3; the harp and the clarinet sit an octave above it.
  const tonic = 45 + ((d.tonic + 5) % 12);
  const high = tonic + 12;
  const v = voices();
  const picks = d.picks;
  const bars = picks.length;
  const rootAt = (bar: number) => mode.roots[(bar >> 2) & 7];

  picks.forEach((p, i) => {
    const t = i * BEAT;
    const swell = SWELL[i & 7];
    if (p.texture === 'void') {
      // The loom is still: a touch on the root every other bar keeps the warp company.
      if ((i & 1) === 0) v.harp.notes.push({ time: t, dur: 3.5, pitch: high + semis(rootAt(i)), vel: 0.22 });
      return;
    }
    v.beater.notes.push({ time: t, dur: 0.4, pitch: 43, vel: 0.5 }, { time: t + 2, dur: 0.15, pitch: 79, vel: 0.2 });
    harpBar(v.harp.notes, p, i, t, high, semis, swell, rootAt(i));
  });

  // The warp: root and fifth, bowed again every four bars.
  for (let bar = 0; bar < bars; bar += 4) {
    const length = Math.min(4, bars - bar) * BEAT;
    const root = rootAt(bar);
    let low = tonic - 12 + semis(root);
    if (low < 36) low += 12;
    v.cello.notes.push({ time: bar * BEAT, dur: length + 0.1, pitch: low, vel: 0.42 + SWELL[(bar >> 2) & 7] / 2 });
    if (bars >= 24) v.viola.notes.push({ time: bar * BEAT, dur: length + 0.1, pitch: tonic + semis(root + 4), vel: 0.34 });
  }

  if (bars >= 32) clarinetLine(v.clarinet.notes, picks, tonic + 12, semis, rootAt);

  // Tie off: the tonic chord rolled upwards, the warp under it.
  const end = bars * BEAT;
  [0, 4, 7, 9].forEach((degree, k) => v.harp.notes.push({ time: end + 0.14 * k, dur: 6, pitch: high + semis(degree), vel: 0.5 + 0.03 * k }));
  v.cello.notes.push({ time: end, dur: 7, pitch: tonic - 12 < 36 ? tonic : tonic - 12, vel: 0.4 });
  if (bars >= 24) v.viola.notes.push({ time: end, dur: 7, pitch: tonic + 7, vel: 0.3 });
  if (v.clarinet.notes.length) v.clarinet.notes.push({ time: end, dur: 6, pitch: high + 12, vel: 0.36 });

  const tracks = [v.harp, v.cello, v.viola, v.clarinet, v.beater].filter((t) => t.notes.length);
  for (const t of tracks) t.notes.sort((a, b) => a.time - b.time || a.pitch - b.pitch);

  const map: Array<[number, number]> = picks.map((p, i) => [i * BEAT, p.start]);
  map.push([end, d.size]);

  return {
    bpm: d.bpm,
    beats: end + 7,
    tracks,
    key: L(`${NOTE_NAMES[tonic % 12]} ${mode.name.zh}`, `${NOTE_NAMES[tonic % 12]} ${mode.name.en}`),
    meter: [4, 4],
    reverb: { size: 0.7, damp: 0.5 },
    echo: { beats: 1.5, feedback: 0.22 },
    master: {},
    map,
    parts: bands(picks, end),
  };
}

/** One bar of the harp: the shafts the pick floats over, out on even bars and back on odd ones. */
function harpBar(out: Note[], p: Pick, bar: number, t: number, high: number, semis: (d: number) => number, swell: number, root: number): void {
  const back = (bar & 1) === 1;
  const slots: Array<[slot: number, shaft: number]> = [];
  for (let s = 0; s < SHAFTS; s++) if (lifted(p, s)) slots.push([back ? SHAFTS - 1 - s : s, s]);
  slots.sort((a, b) => a[0] - b[0]);
  // One note of the bar, chosen by everything in the stretch, sounds with the third above it.
  const paired = slots.length ? (p.hash >>> 24) % slots.length : -1;
  slots.forEach(([slot, shaft], k) => {
    const next = k + 1 < slots.length ? slots[k + 1][0] : SHAFTS + 1;
    const pitch = high + semis(root + shaft + DRIFT[bar & 7]);
    const vel = 0.46 + swell + (shaft === p.lead ? 0.14 : 0) + ((p.hash >>> (shaft * 3)) & 7) / 100;
    out.push({ time: t + slot / 2, dur: Math.min(3, (next - slot) / 2 + 0.25), pitch, vel });
    if (k === paired) out.push({ time: t + slot / 2, dur: Math.min(3, (next - slot) / 2 + 0.25), pitch: high + semis(root + shaft + DRIFT[bar & 7] + 2), vel: vel * 0.7 });
    // In full figure a second shuttle follows a quaver behind, an octave up.
    if (p.texture === 'dense' && pitch < high + 17) out.push({ time: t + slot / 2 + 0.5, dur: 0.75, pitch: pitch + 12, vel: vel * 0.5 });
  });
  if (p.texture === 'structured') out.push({ time: t, dur: 4, pitch: high - 12 + semis(root), vel: 0.42 + swell });
}

/** The clarinet: a chord tone near the contour for every two bars, resting on each fourth. */
function clarinetLine(out: Note[], picks: readonly Pick[], base: number, semis: (d: number) => number, rootAt: (bar: number) => number): void {
  for (let k = 0; 2 * k + 1 < picks.length; k++) {
    const bar = 2 * k;
    const p = picks[bar];
    if (p.texture === 'void' || p.texture === 'sparse') continue;
    if ((k & 3) === 3 && ((p.hash >>> 9) & 3) !== 0) continue;
    const root = rootAt(bar);
    const tones = [root + 2, root + 4, root + 7, root + 9, root + 11];
    const want = CONTOUR[k & 7];
    let at = 0;
    for (let j = 1; j < tones.length; j++) if (Math.abs(tones[j] - want) < Math.abs(tones[at] - want)) at = j;
    at = Math.max(0, Math.min(tones.length - 1, at + [-1, 0, 0, 0, 1][(p.hash >>> 4) % 5]));
    const degree = tones[at];
    const vel = 0.42 + SWELL[bar & 7];
    const t = bar * BEAT;
    if ((p.hash >>> 12) & 1) {
      // Two notes: the chord tone, then its neighbour.
      out.push({ time: t, dur: 3.9, pitch: base + semis(degree), vel });
      out.push({ time: t + 4, dur: 3.5, pitch: base + semis(degree + ((p.hash >>> 13) & 1 ? 1 : -1)), vel: vel - 0.05 });
    } else {
      out.push({ time: t, dur: 7.5, pitch: base + semis(degree), vel });
    }
  }
}

/** Name the bands of the cloth: a new part where the texture changes and stays changed. */
function bands(picks: readonly Pick[], end: number): Score['parts'] {
  const parts: Score['parts'] = [];
  let since = -4;
  let current: Texture | null = null;
  picks.forEach((p, i) => {
    if (p.texture === current || i - since < 4 || parts.length >= 12) return;
    // A change has to last two bars to count.
    if (i + 1 < picks.length && picks[i + 1].texture !== p.texture) return;
    current = p.texture;
    since = i;
    parts.push({ beat: i * BEAT, label: BANDS[p.texture] });
  });
  if (!parts.length) parts.push({ beat: 0, label: BANDS[picks[0]?.texture ?? 'void'] });
  parts.push({ beat: end, label: L('收边', 'Tying off') });
  return parts;
}

export const music: Reader<Score> = {
  styles: [{ id: 'loom-song', name: L('Claude Fable 5.2', 'Claude Fable 5.2') }],
  read: ({ bytes, profile }) => loomSong(draft(bytes, profile)),
};
