import { describe, expect, it } from 'vitest';
import { targetSeconds } from '../src/authors/fileart/music/compose.ts';
import { counterLine } from '../src/authors/fileart/music/counterpoint.ts';
import { music } from '../src/authors/fileart/music/index.ts';
import { type MelodyNote, arcLevel, elaborate } from '../src/authors/fileart/music/melody.ts';
import { Key, METERS, bassDegree, inMode, progression } from '../src/authors/fileart/music/theory.ts';
import { Rng } from '../src/core/rng.ts';
import { profileFile } from '../src/core/profile.ts';
import type { Score } from '../src/core/types.ts';
import { encodeMidi } from '../src/render/audio/export.ts';
import { SAMPLES, noise, zeros } from '../src/samples.ts';
import { poemsZip } from './fixtures.ts';

const read = (style: string, bytes: Uint8Array): Score => music.read({ bytes, profile: profileFile(bytes), style });
const seconds = (s: Score) => (s.beats * 60) / s.bpm;
const barBeats = (s: Score) => (s.meter[0] * 4) / s.meter[1];
const ids = music.styles.map((s) => s.id);
const track = (s: Score, en: string) => s.tracks.find((t) => t.name.en === en);

/** What a listener hears first: beat, speed, feel, scale, lead sound, band and how busy it is. */
function traits(s: Score) {
  const sounds = new Set(s.tracks.map((t) => (t.patch.wave === 'kit' ? `kit:${t.patch.kit}` : t.patch.wave)));
  const notes = s.tracks.reduce((n, t) => n + t.notes.length, 0);
  // Where the off-beat eighths land: 0.5 is straight, two thirds is a full shuffle.
  const offs = s.tracks.flatMap((t) => t.notes.map((n) => n.time % 1)).filter((f) => f > 0.3 && f < 0.8).sort((a, b) => a - b);
  const counts = new Array(12).fill(0);
  let pitched = 0;
  for (const t of s.tracks) if (t.patch.wave !== 'kit') for (const n of t.notes) (counts[n.pitch % 12]++, pitched++);
  return {
    meter: s.meter.join('/'),
    bpm: s.bpm,
    swing: offs.length ? offs[offs.length >> 1] : 0.5,
    palette: counts.filter((c) => c / pitched >= 0.02).length,
    lead: s.tracks[0].patch.wave,
    sounds,
    density: notes / seconds(s),
  };
}

describe('styles', () => {
  it('offers about ten, all with localized names', () => {
    expect(ids.length).toBeGreaterThanOrEqual(8);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of music.styles) {
      expect(s.name.zh.length).toBeGreaterThan(0);
      expect(s.name.en.length).toBeGreaterThan(0);
      expect(s.name.zh + s.name.en).not.toMatch(/[·•]/);
    }
  });

  it('use more than one meter', () => {
    const meters = new Set(ids.map((id) => read(id, poemsZip()).meter.join('/')));
    expect(meters.size).toBeGreaterThanOrEqual(3);
  });

  it.each([['a zip', poemsZip()], ['an empty file', new Uint8Array(0)], ['noise', noise(1 << 16, 2)]] as const)('differ from each other in at least two ways for %s', (_, bytes) => {
    const all = ids.map((id) => [id, traits(read(id, bytes))] as const);
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const [ia, a] = all[i];
        const [ib, b] = all[j];
        const shared = [...a.sounds].filter((x) => b.sounds.has(x)).length;
        const union = new Set([...a.sounds, ...b.sounds]).size;
        const ways = [
          a.meter !== b.meter,
          Math.abs(a.bpm - b.bpm) >= 10,
          Math.abs(a.swing - b.swing) >= 0.08,
          Math.abs(a.palette - b.palette) >= 2,
          a.lead !== b.lead,
          shared / union < 0.5,
          Math.max(a.density, b.density) / Math.min(a.density, b.density) > 1.5,
        ].filter(Boolean).length;
        if (ways < 2) throw new Error(`${ia} and ${ib} differ in only ${ways} way(s)`);
      }
    }
  });
});

describe('length', () => {
  it('follows the file size, slower than the size itself, and levels off at eight minutes', () => {
    expect(targetSeconds(0)).toBeGreaterThan(30);
    expect(targetSeconds(0)).toBeLessThan(40);
    for (let n = 1; n < 1 << 26; n *= 4) expect(targetSeconds(n * 4)).toBeGreaterThanOrEqual(targetSeconds(n));
    expect(targetSeconds(1 << 20)).toBeGreaterThan(210);
    expect(targetSeconds(1 << 20)).toBeLessThan(240);
    // Ten times the bytes, about twice the music.
    expect(targetSeconds(10 << 20)).toBeGreaterThan(450);
    expect(targetSeconds(10 << 20)).toBeLessThanOrEqual(480);
    expect(targetSeconds(1 << 30)).toBe(480);
  });

  it.each(ids)('%s: tiny files are short, 1 MiB files are long', (id) => {
    const tiny = seconds(read(id, new Uint8Array(0)));
    expect(tiny).toBeGreaterThan(28);
    expect(tiny).toBeLessThan(58);
    const large = seconds(read(id, zeros(1 << 20)));
    expect(large).toBeGreaterThan(200);
    expect(large).toBeLessThan(250);
  });
});

describe('quiet files', () => {
  it.each(ids)('%s: empty and all-zero files still make music', (id) => {
    for (const bytes of [new Uint8Array(0), zeros(4096)]) {
      const s = read(id, bytes);
      expect(s.tracks.length).toBeGreaterThanOrEqual(2);
      const pitched = s.tracks.filter((t) => t.patch.wave !== 'kit');
      expect(pitched.reduce((n, t) => n + t.notes.length, 0)).toBeGreaterThan(40);
      // Something keeps sounding: no gap longer than two bars.
      const onsets = s.tracks.flatMap((t) => t.notes.map((n) => n.time)).sort((a, b) => a - b);
      for (let i = 1; i < onsets.length; i++) expect(onsets[i] - onsets[i - 1]).toBeLessThanOrEqual(2 * barBeats(s));
    }
  });
});

describe('guzheng', () => {
  it('stays on five notes', () => {
    for (const bytes of [new Uint8Array(0), poemsZip(), noise(20000, 4), SAMPLES[0].bytes()]) {
      const s = read('guzheng', bytes);
      for (const name of ['Guzheng, right hand', 'Guzheng, left hand']) {
        const pcs = new Set(track(s, name)!.notes.map((n) => n.pitch % 12));
        expect(pcs.size).toBeLessThanOrEqual(5);
      }
      expect(s.key.zh).toMatch(/调式/);
    }
  });
});

describe('minimalism', () => {
  it('lets the second marimba drift out of phase with the first', () => {
    const s = read('minimal', noise(1 << 16, 8));
    const a = track(s, 'Marimba 1')!;
    const b = track(s, 'Marimba 2')!;
    const bar = barBeats(s);
    const pattern = (notes: Score['tracks'][number]['notes'], k: number) =>
      notes.filter((n) => n.time >= k * bar - 0.01 && n.time < (k + 1) * bar - 0.01).map((n) => `${Math.round((n.time - k * bar) * 4)}:${n.pitch}`).join(' ');
    const bodyStart = Math.round(s.map[1][0] / bar);
    const same = pattern(a.notes, bodyStart) === pattern(b.notes, bodyStart);
    let drifted = false;
    for (let k = bodyStart + 4; k < bodyStart + 24; k++) if (pattern(a.notes, k) !== pattern(b.notes, k)) drifted = true;
    expect(same).toBe(true);
    expect(drifted).toBe(true);
  });
});

describe('blues', () => {
  it('bends notes and names its key plainly', () => {
    const s = read('blues', poemsZip());
    expect(s.key.en).toMatch(/blues$/);
    expect(s.tracks.some((t) => t.notes.some((n) => n.slide))).toBe(true);
    expect(s.meter).toEqual([4, 4]);
  });
});

describe('midi', () => {
  it('writes the score meter as the time signature', () => {
    for (const id of ids) {
      const s = read(id, poemsZip());
      const midi = encodeMidi(s);
      const at = midi.findIndex((b, i) => b === 0xff && midi[i + 1] === 0x58 && midi[i + 2] === 4);
      expect(at).toBeGreaterThan(0);
      expect(midi[at + 3]).toBe(s.meter[0]);
      expect(2 ** midi[at + 4]).toBe(s.meter[1]);
    }
  });
});

describe('pop ballad', () => {
  const s = read('pop', zeros(1 << 18));
  const labels = s.parts.map((p) => p.label.en.replace(' (key up)', ''));

  it('is laid out as verse, pre-chorus and chorus', () => {
    expect(labels.slice(0, 4)).toEqual(['Intro', 'Verse', 'Pre-chorus', 'Chorus']);
    expect(labels.filter((l) => l === 'Chorus').length).toBeGreaterThanOrEqual(2);
  });

  it('repeats its hook in every chorus, above the verse', () => {
    const melody = track(s, 'Melody')!.notes;
    const bar = barBeats(s);
    const within = (i: number) => melody.filter((n) => n.time >= s.parts[i].beat && n.time < s.parts[i].beat + 2 * bar);
    const shape = (ns: typeof melody) => ns.map((n, k) => `${((n.time - ns[0].time) * 4).toFixed(0)}/${k ? n.pitch - ns[k - 1].pitch : 0}`).join(' ');
    const choruses = labels.flatMap((l, i) => (l === 'Chorus' ? [i] : []));
    for (const i of choruses) expect(shape(within(i))).toBe(shape(within(choruses[0])));
    const mean = (ns: typeof melody) => ns.reduce((a, n) => a + n.pitch, 0) / ns.length;
    expect(mean(within(choruses[0]))).toBeGreaterThan(mean(within(labels.indexOf('Verse'))));
  });
});

describe('harmony', () => {
  const C = new Key(0, 'major');
  const pcs = (chord: string) => [0, 2, 4, 6].map((d) => (C.pitch(progression(chord)[0].root + d, progression(chord)[0]) % 12));

  it('spells tritone substitutes and borrowed chords on a lowered root', () => {
    expect(pcs('*bII7')).toEqual([1, 5, 8, 11]);
    expect(pcs('bVI7')).toEqual([8, 0, 3, 7]);
    expect(pcs('*bVII9')).toEqual([10, 2, 5, 8]);
  });

  it('reads inversions, and a first-inversion diminished chord keeps its bass', () => {
    const [six, cadential, ii6] = progression('I6 I64 ii6');
    expect([six.inv, cadential.inv]).toEqual([1, 2]);
    expect([bassDegree(six), bassDegree(cadential)]).toEqual([2, 4]);
    // In a minor key ii is diminished; ii6 becomes iv over the same bass note.
    const minor = inMode(ii6, 'minor');
    expect(bassDegree(minor)).toBe(bassDegree(ii6));
    expect(minor.root).toBe(3);
  });
});

describe('counterpoint', () => {
  const meter = METERS['4/4'];
  const key = new Key(0, 'major');
  const chords = progression('I vi ii V^ I IV V^ I');
  const chordAt = (bar: number) => chords[bar % 8];
  const tune: MelodyNote[] = [4, 5, 4, 3, 2, 3, 4, 7, 7, 5, 4, 3, 2, 1, 1, 0].map((d, i) => ({ step: i * 8, len: 8, degree: d + 7 }));
  const line = counterLine(tune, chordAt, 8, meter, key, 0, { low: 55, high: 76, suspensions: true });
  const at = (notes: MelodyNote[], step: number) => notes.find((n) => n.step <= step && n.step + n.len > step);
  const pitch = (n: MelodyNote, step: number) => key.pitch(n.degree, chordAt(Math.floor(step / 16)));

  it('stays under the melody and moves mostly by step', () => {
    let steps = 0;
    for (let i = 0; i < line.length; i++) {
      const step = line[i].step;
      const top = at(tune, step);
      if (top) expect(pitch(top, step)).toBeGreaterThan(pitch(line[i], step));
      if (i && Math.abs(line[i].degree - line[i - 1].degree) <= 1) steps++;
    }
    expect(steps / (line.length - 1)).toBeGreaterThan(0.6);
  });

  it('never moves in parallel fifths or octaves with the melody', () => {
    let prev: [number, number] | null = null;
    for (let step = 0; step < 128; step += 8) {
      const [m, c] = [at(tune, step), at(line, step)];
      if (!m || !c) continue;
      const pair: [number, number] = [pitch(m, step), pitch(c, step)];
      if (prev && pair[0] !== prev[0] && pair[1] !== prev[1] && Math.sign(pair[0] - prev[0]) === Math.sign(pair[1] - prev[1])) {
        const [a, b] = [(prev[0] - prev[1]) % 12, (pair[0] - pair[1]) % 12];
        expect(a === b && (a === 0 || a === 7)).toBe(false);
      }
      prev = pair;
    }
  });
});

describe('progressive variation', () => {
  it('starts plain, peaks past the middle and eases toward the end', () => {
    const levels = Array.from({ length: 10 }, (_, i) => arcLevel(i, 10, 3));
    expect(levels[0]).toBe(0);
    expect(Math.max(...levels)).toBe(3);
    expect(levels.indexOf(3)).toBeGreaterThanOrEqual(5);
    expect(levels[9]).toBeLessThan(3);
  });

  it('adds notes off the strong beats and leaves the cadence bar plain', () => {
    const meter = METERS['4/4'];
    const plain: MelodyNote[] = [0, 2, 4, 2, 5, 3, 1, 0].map((d, i) => ({ step: i * 8, len: 8, degree: d }));
    const rich = elaborate(plain, meter, 3, new Rng(7));
    expect(rich.length).toBeGreaterThan(plain.length);
    for (const n of plain) if (n.step % 8 === 0) expect(rich.some((r) => r.step === n.step && r.degree === n.degree)).toBe(true);
    expect(rich.filter((n) => n.step >= 48)).toEqual(plain.filter((n) => n.step >= 48));
  });
});

describe('melody', () => {
  it('never leaps a tritone in the tonal styles', () => {
    const leads: Record<string, string> = { piano: 'Right hand', lofi: 'Flute', chip: 'Lead', bossa: 'Flute', synthwave: 'Lead', pop: 'Melody' };
    for (const [id, lead] of Object.entries(leads)) {
      for (const bytes of [poemsZip(), noise(1 << 15, 3)]) {
        const notes = track(read(id, bytes), lead)!.notes;
        for (let i = 1; i < notes.length; i++) expect(Math.abs(notes[i].pitch - notes[i - 1].pitch), id).not.toBe(6);
      }
    }
  });
});

describe('music box', () => {
  it('sings a round: the second voice plays the tune eight bars later, an octave down', () => {
    const s = read('musicbox', zeros(1 << 17));
    const bar = barBeats(s);
    const tune = track(s, 'Melody')!.notes;
    const round = track(s, 'Round')!.notes;
    expect(round.length).toBeGreaterThan(20);
    const key = (t: number, p: number) => `${Math.round(t * 8)}:${p}`;
    const heard = new Set(tune.map((n) => key(n.time + 8 * bar, n.pitch - 12)));
    const echoed = round.filter((n) => heard.has(key(n.time, n.pitch))).length;
    expect(echoed / round.length).toBeGreaterThan(0.9);
  });
});

describe('lo-fi', () => {
  it('keeps one four-bar loop under the whole body', () => {
    const s = read('lofi', noise(1 << 16, 5));
    const bar = barBeats(s);
    const bass = track(s, 'Bass')!.notes;
    const [from, to] = [s.map[1][0], s.map[2][0]];
    const downbeat = (t: number) => bass.find((n) => Math.abs(n.time - t) < 0.05)?.pitch;
    let same = 0;
    let all = 0;
    for (let t = from + 4 * bar; t < to - 0.01; t += bar) {
      const [a, b] = [downbeat(t), downbeat(t - 4 * bar)];
      if (a === undefined || b === undefined) continue;
      all++;
      if (a % 12 === b % 12) same++;
    }
    expect(all).toBeGreaterThan(8);
    expect(same).toBe(all);
  });
});
