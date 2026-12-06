/**
 * Files to try without bringing one: well-known small files, rebuilt byte for byte here
 * (texts are public domain, the rest is generated), and a few controlled experiments.
 */

import { dsin } from './core/dmath.ts';
import { L } from './core/lang.ts';
import type { Localized } from './core/types.ts';
import { Rng } from './core/rng.ts';

export interface Sample {
  id: string;
  /** Short button label. */
  label: Localized;
  name: string;
  /** One line on what the file is. */
  note: Localized;
  bytes(): Uint8Array;
}

const utf8 = (text: string) => new TextEncoder().encode(text);

/** A 908-byte ZIP holding two classical poems, a note and 256 zero bytes. */
const POEMS_ZIP =
  'UEsDBBQAAAgIAAAAIVzrqlX6SQAAAEoAAAANAAAA6Z2Z5aSc5oCdLnR4dHu6q+tpZ++zGX3P5nQ8be18v6fn+bSJz2asfzpnw5MdXS/nzHnc0MT1ZMe+p0u2PJszG6Lu/Z6eJ3v7QCINc59NbX2ycyFIEQBQSwMEFAAACAgAAAAhXAKMjRxPAAAASgAAAAoAAADmmKXmmZMudHh0AUoAtf/mmKXnnKDkuI3op4nmmZPvvIzlpITlpITpl7vllbzpuJ/jgIIK5aSc5p2l6aOO6Zuo5aOw77yM6Iqx6JC955+l5aSa5bCR44CCClBLAwQUAAAICAAAACFcEfjfFFIAAABNAAAACQAAAHJlYWRtZS5tZAFNALL/IyDkuKTpppbkupToqIDnu53lj6UKCuaKhOW9leS6jiAyMDI2IOW5tOWGrOOAguavj+mmluWbm+WPpe+8jOavj+WPpeS6lOWtl+OAggpQSwMEFAAACAAAAAAhXFiFlg0AAQAAAAEAAA4AAABkYXRhL2VtcHR5LmJpbgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABQSwECFAAUAAAICAAAACFc66pV+kkAAABKAAAADQAAAAAAAAAAAAAAAAAAAAAA6Z2Z5aSc5oCdLnR4dFBLAQIUABQAAAgIAAAAIVwCjI0cTwAAAEoAAAAKAAAAAAAAAAAAAAAAAHQAAADmmKXmmZMudHh0UEsBAhQAFAAACAgAAAAhXBH43xRSAAAATQAAAAkAAAAAAAAAAAAAAAAA6wAAAHJlYWRtZS5tZFBLAQIUABQAAAgAAAAAIVxYhZYNAAEAAAABAAAOAAAAAAAAAAAAAAAAAGQBAABkYXRhL2VtcHR5LmJpblBLBQYAAAAABAAEAOYAAACQAgAAAAA=';

function base64(text: string): Uint8Array {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function zeros(n = 4096): Uint8Array {
  return new Uint8Array(n);
}

/** All zeros except one byte in the middle. */
export function oneChange(n = 4096): Uint8Array {
  const b = new Uint8Array(n);
  b[n >> 1] = 0xff;
  return b;
}

export function noise(n = 4096, seed = 20261204): Uint8Array {
  const rng = new Rng(seed);
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i++) b[i] = rng.next() & 255;
  return b;
}

/* -------------------------------------------------------------- classics */

const QUIET_NIGHT = '静夜思\n李白\n\n床前明月光，\n疑是地上霜。\n举头望明月，\n低头思故乡。\n';

const DAO = '道德经 第一章\n\n道可道，非常道；名可名，非常名。\n无名天地之始；有名万物之母。\n故常无欲，以观其妙；常有欲，以观其徼。\n此两者，同出而异名，同谓之玄。\n玄之又玄，众妙之门。\n';

const SONNET = `Sonnet 18

Shall I compare thee to a summer's day?
Thou art more lovely and more temperate:
Rough winds do shake the darling buds of May,
And summer's lease hath all too short a date;
Sometime too hot the eye of heaven shines,
And often is his gold complexion dimm'd;
And every fair from fair sometime declines,
By chance or nature's changing course untrimm'd;
But thy eternal summer shall not fade,
Nor lose possession of that fair thou ow'st;
Nor shall death brag thou wander'st in his shade,
When in eternal lines to time thou grow'st:
   So long as men can breathe or eyes can see,
   So long lives this, and this gives life to thee.
`;

const HELLO = '#include <stdio.h>\n\nmain()\n{\n    printf("hello, world\\n");\n}\n';

/** The 43-byte transparent 1 x 1 GIF that once held web page layouts together. */
const SPACER_GIF = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';

/** Digits of pi after the point, by Machin's formula; ten guard digits absorb rounding. */
export function piText(digits = 10_000): Uint8Array {
  const scale = 10n ** BigInt(digits + 10);
  const arctanInverse = (x: bigint) => {
    const x2 = x * x;
    let term = scale / x;
    let sum = 0n;
    for (let k = 1n, sign = 1n; term; k += 2n, sign = -sign, term /= x2) sum += (sign * term) / k;
    return sum;
  };
  const all = (4n * (4n * arctanInverse(5n) - arctanInverse(239n))).toString();
  const lines = ['3.'];
  for (let i = 1; i <= digits; i += 100) lines.push(all.slice(i, Math.min(i + 100, digits + 1)));
  return utf8(`${lines.join('\n')}\n`);
}

/** One second of the 440 Hz tuning A, 16-bit mono at 44.1 kHz. */
export function a440(): Uint8Array {
  const rate = 44100;
  const frames = rate;
  const out = new Uint8Array(44 + frames * 2);
  const v = new DataView(out.buffer);
  const tag = (at: number, text: string) => [...text].forEach((c, i) => (out[at + i] = c.charCodeAt(0)));
  tag(0, 'RIFF');
  v.setUint32(4, 36 + frames * 2, true);
  tag(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  tag(36, 'data');
  v.setUint32(40, frames * 2, true);
  const fade = rate / 100;
  for (let i = 0; i < frames; i++) {
    const edge = Math.min(1, i / fade, (frames - 1 - i) / fade);
    v.setInt16(44 + i * 2, Math.round(dsin((2 * Math.PI * 440 * i) / rate) * 0.5 * 32767 * edge), true);
  }
  return out;
}

/** The Mandelbrot set as a 128 x 96 24-bit BMP. */
export function mandelbrot(width = 128, height = 96): Uint8Array {
  const row = Math.ceil((width * 3) / 4) * 4; // BMP rows are padded to four bytes
  const size = 54 + row * height;
  const out = new Uint8Array(size);
  const v = new DataView(out.buffer);
  out[0] = 0x42;
  out[1] = 0x4d;
  v.setUint32(2, size, true);
  v.setUint32(10, 54, true);
  v.setUint32(14, 40, true);
  v.setInt32(18, width, true);
  v.setInt32(22, height, true);
  v.setUint16(26, 1, true);
  v.setUint16(28, 24, true);
  v.setUint32(34, row * height, true);
  v.setUint32(38, 2835, true);
  v.setUint32(42, 2835, true);
  const max = 64;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cr = -2.2 + (x / width) * 3.2;
      const ci = -1.2 + (y / height) * 2.4;
      let zr = 0;
      let zi = 0;
      let n = 0;
      while (n < max && zr * zr + zi * zi <= 4) {
        const t = zr * zr - zi * zi + cr;
        zi = 2 * zr * zi + ci;
        zr = t;
        n++;
      }
      const t = n / max;
      const at = 54 + y * row + x * 3;
      // Bottom-up rows; pixels are stored blue, green, red.
      out[at] = n === max ? 0 : Math.floor(8.5 * (1 - t) ** 3 * t * 255);
      out[at + 1] = n === max ? 0 : Math.floor(15 * (1 - t) ** 2 * t * t * 255);
      out[at + 2] = n === max ? 0 : Math.floor(9 * (1 - t) * t ** 3 * 255);
    }
  }
  return out;
}

/** The theme of Beethoven's Ode to Joy in D major, as a one-track MIDI file. */
export function odeToJoy(): Uint8Array {
  // Pitch and length in quarter notes.
  const A: Array<[number, number]> = [[66, 1], [66, 1], [67, 1], [69, 1], [69, 1], [67, 1], [66, 1], [64, 1], [62, 1], [62, 1], [64, 1], [66, 1]];
  const tune: Array<[number, number]> = [
    ...A, [66, 1.5], [64, 0.5], [64, 2],
    ...A, [64, 1.5], [62, 0.5], [62, 2],
    [64, 1], [64, 1], [66, 1], [62, 1], [64, 1], [66, 0.5], [67, 0.5], [66, 1], [62, 1],
    [64, 1], [66, 0.5], [67, 0.5], [66, 1], [64, 1], [62, 1], [64, 1], [57, 2],
    ...A, [64, 1.5], [62, 0.5], [62, 2],
  ];
  const ppq = 480;
  const events: number[] = [0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, 0x00, 0xc0, 0x00];
  const delta = (ticks: number) => {
    const bytes = [ticks & 0x7f];
    for (ticks >>= 7; ticks; ticks >>= 7) bytes.unshift((ticks & 0x7f) | 0x80);
    return bytes;
  };
  // Each note is released a little early; the silence opens the next event's delta time.
  const gap = 24;
  let rest = 0;
  for (const [pitch, beats] of tune) {
    events.push(...delta(rest), 0x90, pitch, 80, ...delta(Math.round(beats * ppq) - gap), 0x80, pitch, 0);
    rest = gap;
  }
  events.push(...delta(rest), 0xff, 0x2f, 0x00);
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, ppq >> 8, ppq & 255];
  const n = events.length;
  return Uint8Array.from([...header, 0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...events]);
}

export const CLASSICS: readonly Sample[] = [
  { id: 'poem', label: L('静夜思', 'Quiet Night'), name: '静夜思.txt', note: L('李白的五言绝句', 'Li Bai, four lines of five characters'), bytes: () => utf8(QUIET_NIGHT) },
  { id: 'dao', label: L('道德经', 'Tao Te Ching'), name: '道德经第一章.txt', note: L('道可道，非常道', 'The Tao that can be told is not the eternal Tao'), bytes: () => utf8(DAO) },
  { id: 'sonnet', label: L('十四行诗', 'Sonnet 18'), name: 'sonnet-18.txt', note: L('莎士比亚十四行诗第 18 首', "Shakespeare's Sonnet 18"), bytes: () => utf8(SONNET) },
  { id: 'hello', label: L('hello.c', 'hello.c'), name: 'hello.c', note: L('《C 程序设计语言》里的第一个程序', 'The first program in The C Programming Language'), bytes: () => utf8(HELLO) },
  { id: 'mandelbrot', label: L('曼德博集合', 'Mandelbrot'), name: 'mandelbrot.bmp', note: L('曼德博集合，128×96 位图', 'The Mandelbrot set as a 128×96 bitmap'), bytes: () => mandelbrot() },
  { id: 'spacer', label: L('spacer.gif', 'spacer.gif'), name: 'spacer.gif', note: L('早年网页排版用的 1×1 透明图', 'The 1×1 transparent GIF of early web layouts'), bytes: () => base64(SPACER_GIF) },
  { id: 'ode', label: L('欢乐颂', 'Ode to Joy'), name: 'ode-to-joy.mid', note: L('贝多芬《欢乐颂》主题', "The theme of Beethoven's Ode to Joy"), bytes: odeToJoy },
  { id: 'a440', label: L('标准音', 'A440'), name: 'a440.wav', note: L('一秒钟的 440 Hz 标准音', 'One second of the 440 Hz tuning A'), bytes: a440 },
  { id: 'pi', label: L('圆周率', 'Pi'), name: 'pi-10000.txt', note: L('圆周率，小数点后一万位', 'Pi to ten thousand decimal places'), bytes: () => piText() },
];

/* ----------------------------------------------------------- experiments */

export const EXPERIMENTS: readonly Sample[] = [
  { id: 'zeros', label: L('全零 4 KB', 'Zeros, 4 KB'), name: 'zeros.bin', note: L('4,096 个 0x00', '4,096 bytes of 0x00'), bytes: () => zeros() },
  { id: 'one', label: L('改一个字节', 'One byte changed'), name: 'one-change.bin', note: L('同样的全零文件，正中间一个字节改成 0xFF', 'The same zeros with the middle byte set to 0xFF'), bytes: () => oneChange() },
  { id: 'noise', label: L('随机 4 KB', 'Noise, 4 KB'), name: 'noise.bin', note: L('4,096 个随机字节', '4,096 random bytes'), bytes: () => noise() },
  { id: 'zip', label: L('诗集 ZIP', 'Poems ZIP'), name: 'poems.zip', note: L('两首唐诗、一份说明和一个空文件', 'Two Tang poems, a note and an empty file'), bytes: () => base64(POEMS_ZIP) },
];

export const SAMPLES: readonly Sample[] = [...CLASSICS, ...EXPERIMENTS];
