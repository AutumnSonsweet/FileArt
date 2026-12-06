import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Session } from '../app/client.ts';
import { packedFile, seal, sealedSize, wavRoom, wavWith } from '../app/embed.ts';
import type { MusicResult } from '../app/protocol.ts';
import type { Lang, Score } from '../core/types.ts';
import { Failed, Pending } from './Status.tsx';
import { count, formatSize, useT } from './i18n.ts';
import { type Store, download, formatTime, useWork } from './util.ts';

interface Props {
  session: Session;
  author: string;
  style: string;
  stem: string;
  playhead: Store<number | null>;
}

export function MusicView({ session, author, style, stem, playhead }: Props) {
  const { t } = useT();
  const { work, progress, error } = useWork(session, { medium: 'music', author, style });
  if (error) return <Failed message={error} />;
  if (work?.medium !== 'music') return <Pending label={t.composing} progress={progress} />;
  return <Player key={`${author}/${style}`} music={work} name={`${stem}-${style}`} playhead={playhead} session={session} theme={`${author}/${style}`} />;
}

/** File offset under a moment of the piece, from the score's beat-to-offset map. */
function offsetAt(score: Score, seconds: number): number {
  const beat = (seconds * score.bpm) / 60;
  const map = score.map;
  for (let i = 1; i < map.length; i++) {
    const [b1, o1] = map[i];
    if (beat <= b1) {
      const [b0, o0] = map[i - 1];
      return b1 > b0 ? o0 + ((beat - b0) / (b1 - b0)) * (o1 - o0) : o1;
    }
  }
  return map.length ? map[map.length - 1][1] : 0;
}

interface PlayerProps {
  music: MusicResult;
  name: string;
  playhead: Store<number | null>;
  session: Session;
  theme: string;
}

function Player({ music, name, playhead, session, theme }: PlayerProps) {
  const { lang, t, pick } = useT();
  // The WAV carries the file in the low bits of its samples, when a long enough piece has room.
  const [room, setRoom] = useState<{ fits: boolean; max: number } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    void packedFile(session).then((packed) => {
      const max = wavRoom(music.wav);
      if (live) setRoom({ fits: sealedSize(packed, theme) <= max, max });
    });
    return () => {
      live = false;
    };
  }, [session, music, theme]);
  // A copy carrying the file in the low bits of its samples, to be read back in the restore box.
  const saveCarrier = async () => {
    setSaving(true);
    try {
      const carried = wavWith(music.wav, seal(await packedFile(session), theme));
      if (carried) download(carried.wav, 'audio/wav', `${name}-${t.carrierName}.wav`);
    } finally {
      setSaving(false);
    }
  };
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(music.seconds);
  const url = useMemo(() => URL.createObjectURL(new Blob([music.wav], { type: 'audio/wav' })), [music]);
  const { score } = music;

  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  useEffect(() => () => playhead.set(null), [playhead]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const t = audio.current?.currentTime ?? 0;
      setTime(t);
      playhead.set(offsetAt(score, t));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, score, playhead]);

  const seek = (t: number) => {
    const el = audio.current;
    if (!el) return;
    el.currentTime = Math.max(0, Math.min(duration, t));
    setTime(el.currentTime);
    playhead.set(offsetAt(score, el.currentTime));
  };
  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  };

  return (
    <div class="music">
      <audio
        ref={audio}
        src={url}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onLoadedMetadata={(e) => setDuration((e.currentTarget as HTMLAudioElement).duration || music.seconds)}
      />
      <div class="player">
        <button type="button" class="play" aria-label={playing ? t.pause : t.play} onClick={toggle}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5.5v13l10.5-6.5z" />}
          </svg>
        </button>
        <span class="time mono">
          {formatTime(time)} / {formatTime(duration)}
        </span>
        <input
          class="seek"
          type="range"
          min={0}
          max={duration}
          step={0.01}
          value={time}
          aria-label={t.seek}
          style={{ '--fill': `${(time / duration) * 100}%` }}
          onInput={(e) => seek(Number((e.currentTarget as HTMLInputElement).value))}
        />
      </div>
      <Roll score={score} time={time} onSeek={seek} lang={lang} label={t.rollLabel} />
      {music.missing.length > 0 && <p class="aside">{t.synthOnly}</p>}
      <p class="aside">{room && !room.fits ? t.musicNoRoom(formatSize(room.max, t)) : t.musicDecodes}</p>
      <div class="below">
        <p class="specs">
          <span>{pick(score.key)}</span>
          <span>{score.meter.join('/')}</span>
          <span>{Math.round(score.bpm)} BPM</span>
          <span>{lang === 'zh' ? `${score.tracks.length} 个声部` : `${count(score.tracks.length)} voices`}</span>
        </p>
        <div class="actions">
          <button type="button" onClick={() => download(music.wav, 'audio/wav', `${name}.wav`)}>
            {t.saveWav}
          </button>
          <button type="button" onClick={() => download(music.midi as Uint8Array<ArrayBuffer>, 'audio/midi', `${name}.mid`)}>
            {t.saveMidi}
          </button>
          {room?.fits && (
            <button type="button" disabled={saving} onClick={saveCarrier}>
              {saving ? t.preparing : t.saveCarrierWav}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const ROLL_HEIGHT = 220;
const LABELS = 22;
const DRUMS = 16;

function css(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Every note of the piece, with section labels and a playhead. Click to seek. */
function Roll({ score, time, onSeek, lang, label }: { score: Score; time: number; onSeek(seconds: number): void; lang: Lang; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [theme, setTheme] = useState(0);
  const seconds = (score.beats * 60) / score.bpm;

  useEffect(() => {
    const el = canvas.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    const media = matchMedia('(prefers-color-scheme: dark)');
    const onTheme = () => setTheme((n) => n + 1);
    media.addEventListener('change', onTheme);
    return () => {
      observer.disconnect();
      media.removeEventListener('change', onTheme);
    };
  }, []);

  // `theme` is a dependency so a colour scheme change redraws with the new colours.
  const base = useMemo(() => (width ? drawNotes(score, width, lang) : null), [score, width, theme, lang]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !base) return;
    const dpr = base.dpr;
    if (el.width !== base.canvas.width) {
      el.width = base.canvas.width;
      el.height = base.canvas.height;
    }
    const ctx = el.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.drawImage(base.canvas, 0, 0);
    const x = Math.round((time / seconds) * width * dpr);
    ctx.fillStyle = css('--accent');
    ctx.fillRect(Math.min(x, el.width - 2 * dpr), 0, 2 * dpr, el.height);
  }, [base, time, seconds, width]);

  const click = (e: MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    onSeek(((e.clientX - rect.left) / rect.width) * seconds);
  };

  return <canvas ref={canvas} class="roll" style={{ height: `${ROLL_HEIGHT}px` }} onClick={click} aria-label={label} role="img" />;
}

function drawNotes(score: Score, width: number, lang: Lang): { canvas: HTMLCanvasElement; dpr: number } {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(ROLL_HEIGHT * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const colors = [1, 2, 3, 4, 5, 6].map((i) => css(`--roll-${i}`));
  const grid = css('--line');
  const muted = css('--muted');
  const beats = Math.max(1, score.beats);
  const X = (beat: number) => (beat / beats) * width;

  const melodic = score.tracks.filter((t) => !t.patch.kit);
  let lo = 127;
  let hi = 0;
  for (const t of melodic) for (const n of t.notes) {
    lo = Math.min(lo, n.pitch);
    hi = Math.max(hi, n.pitch);
  }
  if (lo > hi) [lo, hi] = [60, 72];
  lo -= 1;
  hi += 1;
  const top = LABELS;
  const bottom = ROLL_HEIGHT - DRUMS - 4;
  const row = (bottom - top) / (hi - lo + 1);
  const Y = (pitch: number) => top + (hi - pitch) * row;

  ctx.font = `12px ${getComputedStyle(document.body).fontFamily}`;
  ctx.textBaseline = 'middle';
  let free = 0;
  for (const p of score.parts) {
    const x = Math.round(X(p.beat)) + 0.5;
    ctx.fillStyle = grid;
    ctx.fillRect(x, top - 4, 1, ROLL_HEIGHT - top + 4);
    // Long pieces have many sections; skip a label rather than overprint its neighbour.
    if (x + 5 < free) continue;
    ctx.fillStyle = muted;
    ctx.fillText(p.label[lang], x + 5, LABELS / 2);
    free = x + 5 + ctx.measureText(p.label[lang]).width + 6;
  }

  let k = 0;
  for (const t of score.tracks) {
    if (t.patch.kit) {
      ctx.fillStyle = muted;
      for (const n of t.notes) {
        const lane = n.pitch <= 36 ? 2 : n.pitch <= 40 ? 1 : 0;
        ctx.globalAlpha = 0.35 + 0.5 * n.vel;
        ctx.fillRect(X(n.time), ROLL_HEIGHT - DRUMS + lane * 5, 1.5, 3);
      }
      continue;
    }
    ctx.fillStyle = colors[k++ % colors.length];
    for (const n of t.notes) {
      ctx.globalAlpha = 0.45 + 0.55 * n.vel;
      ctx.fillRect(X(n.time), Y(n.pitch), Math.max(1.5, X(n.dur) - 0.5), Math.max(1.5, row - 0.5));
    }
  }
  ctx.globalAlpha = 1;
  return { canvas, dpr };
}
