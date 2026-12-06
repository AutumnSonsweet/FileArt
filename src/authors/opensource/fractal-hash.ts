/*!
 * Port of Fractal-Hash's image (https://github.com/tyrenker/fractal-hash, commit abbf4ea).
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
 * The 32 bytes Fractal-Hash reads are the file's SHA-256, exactly what the original's normalizer
 * makes of `sha256sum` output. The fractals are those of src/fractals/*.ts and the colours those
 * of src/color/*.ts; the image is the core render its PNG renderer writes, at 512 pixels.
 * Changes: Math.sin, Math.cos and Math.log2 are dsin, dcos and dlog2; the rotations of the
 * symmetry pass are worked out once rather than per point; and the pixels that pass leaves empty,
 * transparent in the original's PNG, get the background colour of its other renderers (#0a0a0a
 * when byte 20 is over 127, else #fafafa).
 */

import { PI, dcos, dlog2, dsin } from '../../core/dmath.ts';
import type { Artwork } from '../../core/types.ts';
import { sha256 } from './sha256.ts';

const SIZE = 512;

type FractalType = 'julia' | 'sierpinski' | 'lsystem' | 'dragon' | 'koch' | 'flame';
type Harmony = 'complementary' | 'analogous' | 'triadic' | 'split-complementary';
type Saturation = 'vibrant' | 'pastel' | 'neon';

interface Color {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface FractalConfig {
  fractalType: FractalType;
  seed: { cReal: number; cImaginary: number };
  palette: { baseHue: number; saturationProfile: Saturation; harmony: Harmony };
  symmetry: { order: number; reflectionAxis: number };
  iterations: number;
  rotation: number;
  branchAngle: number;
  viewport: { zoom: number; centerX: number; centerY: number };
  background: { darkMode: boolean };
}

/* ------------------------------------------------------- parameter-extractor.ts */

const FRACTAL_TYPES: FractalType[] = ['julia', 'sierpinski', 'lsystem', 'dragon', 'koch', 'flame'];

function uint16(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 8) | bytes[offset + 1]) >>> 0;
}

function mapRange(value: number, inMin: number, inMax: number, outMin: number, outMax: number): number {
  return outMin + ((value - inMin) / (inMax - inMin)) * (outMax - outMin);
}

/** Fields the core render never reads (line style, vignette, animation seed) are left out. */
function extractParameters(bytes: Uint8Array): FractalConfig {
  // Fold bytes 24-31 into 0-7 so every input bit reaches the picture.
  const b = new Uint8Array(bytes);
  for (let i = 0; i < 8; i++) b[i] ^= bytes[24 + i];
  return {
    fractalType: FRACTAL_TYPES[uint16(b, 0) % 6],
    seed: { cReal: mapRange(uint16(b, 2), 0, 65535, -2, 2), cImaginary: mapRange(uint16(b, 4), 0, 65535, -2, 2) },
    palette: {
      baseHue: (b[6] / 255) * 360,
      saturationProfile: b[7] <= 85 ? 'vibrant' : b[7] <= 170 ? 'pastel' : 'neon',
      harmony: bytes[8] <= 63 ? 'complementary' : bytes[8] <= 127 ? 'analogous' : bytes[8] <= 191 ? 'triadic' : 'split-complementary',
    },
    symmetry: { order: (bytes[9] % 7) + 2, reflectionAxis: (bytes[10] / 255) * PI },
    iterations: Math.round(mapRange(uint16(bytes, 11), 0, 65535, 64, 512)),
    rotation: (bytes[13] / 255) * 2 * PI,
    branchAngle: (bytes[14] / 255) * PI,
    viewport: {
      zoom: 0.5 + (bytes[15] / 255) * 1.5,
      centerX: mapRange(bytes[16], 0, 255, -0.3, 0.3),
      centerY: mapRange(bytes[17], 0, 255, -0.3, 0.3),
    },
    background: { darkMode: bytes[20] > 127 },
  };
}

/* ---------------------------------------------------------- palette-generator.ts */

function hslToRgb(h: number, s: number, l: number): Color {
  h = ((h % 360) + 360) % 360;
  const hNorm = h / 360;
  const C = (1 - Math.abs(2 * l - 1)) * s;
  const X = C * (1 - Math.abs(((hNorm * 6) % 2) - 1));
  const m = l - C / 2;
  let r = 0, g = 0, b = 0;
  switch (Math.floor(hNorm * 6)) {
    case 0: r = C; g = X; b = 0; break;
    case 1: r = X; g = C; b = 0; break;
    case 2: r = 0; g = C; b = X; break;
    case 3: r = 0; g = X; b = C; break;
    case 4: r = X; g = 0; b = C; break;
    default: r = C; g = 0; b = X; break;
  }
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255), a: 1 };
}

const wrapHue = (h: number) => ((h % 360) + 360) % 360;

const SL: Record<Saturation, { sMin: number; sMax: number; lMin: number; lMax: number }> = {
  vibrant: { sMin: 0.6, sMax: 1.0, lMin: 0.25, lMax: 0.65 },
  pastel: { sMin: 0.3, sMax: 0.7, lMin: 0.4, lMax: 0.85 },
  neon: { sMin: 0.8, sMax: 1.0, lMin: 0.35, lMax: 0.7 },
};

/** Five colours, darkest to lightest. */
function generatePalette({ baseHue, saturationProfile, harmony }: FractalConfig['palette']): Color[] {
  const sl = SL[saturationProfile];
  const hues =
    harmony === 'complementary' ? [baseHue, wrapHue(baseHue + 180)]
    : harmony === 'analogous' ? [wrapHue(baseHue - 30), baseHue, wrapHue(baseHue + 30)]
    : harmony === 'triadic' ? [baseHue, wrapHue(baseHue + 120), wrapHue(baseHue + 240)]
    : [baseHue, wrapHue(baseHue + 150), wrapHue(baseHue + 210)];
  const lRange = sl.lMax - sl.lMin;
  const sRange = sl.sMax - sl.sMin;
  const stops = [
    { h: hues[0], s: sl.sMax, l: sl.lMin },
    { h: hues[1 % hues.length], s: sl.sMin + sRange * 0.4, l: sl.lMin + lRange * 0.35 },
    { h: hues[0], s: sl.sMin + sRange * 0.7, l: sl.lMin + lRange * 0.5 },
    { h: hues[(hues.length - 1) % hues.length], s: sl.sMin + sRange * 0.2, l: sl.lMin + lRange * 0.7 },
    { h: hues[0], s: sl.sMin, l: sl.lMax },
  ];
  return stops.map(({ h, s, l }) => hslToRgb(h, s, l));
}

/* ------------------------------------------------------------------ gradients.ts */

function lerpColor(a: Color, b: Color, t: number): Color {
  return { r: Math.round(a.r + (b.r - a.r) * t), g: Math.round(a.g + (b.g - a.g) * t), b: Math.round(a.b + (b.b - a.b) * t), a: a.a + (b.a - a.a) * t };
}

function mapToPalette(value: number, palette: Color[]): Color {
  const n = palette.length;
  const scaled = value * (n - 1);
  const index = Math.min(Math.floor(scaled), n - 2);
  return lerpColor(palette[index], palette[index + 1], scaled - index);
}

/* ------------------------------------------------------------------- symmetry.ts */

/** Rotations by i * 2π / order, as [cos, sin] pairs; the original works them out per point. */
function rotations(order: number): Array<[number, number]> {
  const step = (2 * PI) / order;
  return Array.from({ length: order }, (_, i) => [dcos(i * step), dsin(i * step)]);
}

/* ----------------------------------------------------------------------- fractals */

type Pixels = Uint8ClampedArray;

function fillBackground(pixels: Pixels, dark: Color, k: number): void {
  const r = Math.round(dark.r * k);
  const g = Math.round(dark.g * k);
  const b = Math.round(dark.b * k);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
    pixels[i + 3] = 255;
  }
}

function renderJulia(config: FractalConfig, width: number, height: number, pixels: Pixels): void {
  const palette = generatePalette(config.palette);
  const { cReal, cImaginary: cImag } = config.seed;
  const maxIter = config.iterations;
  const { zoom, centerX, centerY } = config.viewport;
  const cosRot = dcos(config.rotation);
  const sinRot = dsin(config.rotation);
  const halfW = width / 2;
  const halfH = height / 2;
  const turns = rotations(config.symmetry.order);
  const interior: Color = { r: Math.round(palette[0].r * 0.15), g: Math.round(palette[0].g * 0.15), b: Math.round(palette[0].b * 0.15), a: 1 };
  const escapeSq = 256 * 256;
  const logEscape = dlog2(dlog2(256));
  const written = new Uint8Array(width * height);

  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      if (written[py * width + px]) continue;
      const x0 = (px - halfW) / (halfW * zoom) + centerX;
      const y0 = (py - halfH) / (halfH * zoom) + centerY;
      let zr = x0 * cosRot - y0 * sinRot;
      let zi = x0 * sinRot + y0 * cosRot;
      let iter = 0;
      while (zr * zr + zi * zi < escapeSq && iter < maxIter) {
        const t = zr * zr - zi * zi + cReal;
        zi = 2 * zr * zi + cImag;
        zr = t;
        iter++;
      }
      let color = interior;
      if (iter < maxIter) {
        const smooth = iter + 1 - (dlog2(dlog2(zr * zr + zi * zi)) - logEscape);
        const normalized = (smooth / maxIter) * 8;
        color = mapToPalette(normalized - Math.floor(normalized), palette);
      }
      // Paint every rotated copy, as the original does for its N-fold symmetry.
      for (const [c, s] of turns) {
        const dx = px - halfW;
        const dy = py - halfH;
        const sx = Math.round(halfW + dx * c - dy * s);
        const sy = Math.round(halfH + dx * s + dy * c);
        if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
        const idx = (sy * width + sx) * 4;
        pixels[idx] = color.r;
        pixels[idx + 1] = color.g;
        pixels[idx + 2] = color.b;
        pixels[idx + 3] = Math.round(color.a * 255);
        written[sy * width + sx] = 1;
      }
    }
  }
}

function renderSierpinski(config: FractalConfig, width: number, height: number, pixels: Pixels): void {
  const palette = generatePalette(config.palette);
  fillBackground(pixels, palette[0], 0.12);
  const cx = width / 2;
  const cy = height / 2;
  const scale = 0.8 + ((config.seed.cReal + 2) / 4) * 0.15;
  const r = (Math.min(width, height) * scale) / 2;
  const baseAngle = config.rotation + config.seed.cImaginary * (PI / 4) - PI / 2;
  const vx = [0, 1, 2].map((i) => cx + r * dcos(baseAngle + (i * 2 * PI) / 3));
  const vy = [0, 1, 2].map((i) => cy + r * dsin(baseAngle + (i * 2 * PI) / 3));
  const vc = [palette[1], palette[2], palette[3]];

  // xorshift32, seeded from the Julia constant.
  let state = (Math.round(Math.abs(config.seed.cReal * 1973 + config.seed.cImaginary * 9871)) | 0) || 42;
  const next = () => {
    let x = state;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    state = x;
    return (x >>> 0) / 0xffffffff;
  };

  let px = (vx[0] + vx[1] + vx[2]) / 3;
  let py = (vy[0] + vy[1] + vy[2]) / 3;
  const iterations = Math.min(config.iterations * 500, 250_000);
  const turns = rotations(config.symmetry.order);
  for (let i = 0; i < iterations; i++) {
    // The original can draw exactly 1.0 here once in 2^32 and lose the point; clamp instead.
    const vi = Math.min(2, Math.floor(next() * 3));
    px = (px + vx[vi]) / 2;
    py = (py + vy[vi]) / 2;
    if (i < 20) continue;
    const c = vc[vi];
    for (const [cos, sin] of turns) {
      const dx = px - cx;
      const dy = py - cy;
      const ix = Math.round(cx + dx * cos - dy * sin);
      const iy = Math.round(cy + dx * sin + dy * cos);
      if (ix < 0 || ix >= width || iy < 0 || iy >= height) continue;
      const idx = (iy * width + ix) * 4;
      pixels[idx] = c.r;
      pixels[idx + 1] = c.g;
      pixels[idx + 2] = c.b;
      pixels[idx + 3] = 255;
    }
  }
}

/** Bresenham line into the RGBA buffer. */
function drawLine(pixels: Pixels, w: number, h: number, x0: number, y0: number, x1: number, y1: number, c: Color): void {
  let ix0 = Math.round(x0), iy0 = Math.round(y0);
  const ix1 = Math.round(x1), iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = -Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (ix0 >= 0 && ix0 < w && iy0 >= 0 && iy0 < h) {
      const idx = (iy0 * w + ix0) * 4;
      pixels[idx] = c.r;
      pixels[idx + 1] = c.g;
      pixels[idx + 2] = c.b;
      pixels[idx + 3] = 255;
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; ix0 += sx; }
    if (e2 <= dx) { err += dx; iy0 += sy; }
  }
}

/** Fit a polyline's segments ([x0, y0, x1, y1] each) to the canvas and draw them along the palette. */
function drawSegments(segs: number[], config: FractalConfig, palette: Color[], margin: number, width: number, height: number, pixels: Pixels): void {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < segs.length; i += 2) {
    minX = Math.min(minX, segs[i]);
    maxX = Math.max(maxX, segs[i]);
    minY = Math.min(minY, segs[i + 1]);
    maxY = Math.max(maxY, segs[i + 1]);
  }
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const fit = (Math.min(width, height) * (1 - margin * 2) * config.viewport.zoom) / Math.max(spanX, spanY);
  const offX = width / 2 - (minX + spanX / 2) * fit;
  const offY = height / 2 - (minY + spanY / 2) * fit;
  const total = segs.length / 4;
  for (let i = 0; i < total; i++) {
    const s = i * 4;
    drawLine(pixels, width, height, segs[s] * fit + offX, segs[s + 1] * fit + offY, segs[s + 2] * fit + offX, segs[s + 3] * fit + offY, mapToPalette(i / total, palette));
  }
}

function renderDragon(config: FractalConfig, width: number, height: number, pixels: Pixels): void {
  const palette = generatePalette(config.palette);
  fillBackground(pixels, palette[0], 0.1);
  const folds = Math.min(Math.floor(config.iterations / 30), 15);
  let turns: boolean[] = [true];
  for (let f = 0; f < folds; f++) {
    const flipped = turns.slice().reverse().map((t) => !t);
    turns = [...turns, true, ...flipped];
  }
  let heading = config.rotation;
  let x = 0, y = 0;
  const segs: number[] = [];
  for (const right of turns) {
    heading += right ? -PI / 2 : PI / 2;
    const nx = x + dcos(heading);
    const ny = y + dsin(heading);
    segs.push(x, y, nx, ny);
    x = nx;
    y = ny;
  }
  drawSegments(segs, config, palette, 0.1, width, height, pixels);
}

interface LSystem {
  axiom: string;
  rules: Record<string, string>;
  defaultAngle: number;
  draw: string;
}

const L_SYSTEMS: LSystem[] = [
  { axiom: '0', rules: { 0: '1[0]0', 1: '11' }, defaultAngle: PI / 4, draw: '01' }, // binary tree
  { axiom: 'F', rules: { F: 'F+F-F-F+F' }, defaultAngle: PI / 2, draw: 'F' }, // Koch curve
  { axiom: 'A', rules: { A: 'B-A-B', B: 'A+B+A' }, defaultAngle: PI / 3, draw: 'AB' }, // Sierpinski arrowhead
  { axiom: 'FX', rules: { X: 'X+YF+', Y: '-FX-Y' }, defaultAngle: PI / 2, draw: 'F' }, // dragon
  { axiom: 'X', rules: { X: 'F+[[X]-X]-F[-FX]+X', F: 'FF' }, defaultAngle: PI / 7, draw: 'F' }, // plant
  { axiom: 'X', rules: { X: 'F-[[X]+X]+F[+FX]-X', F: 'FF' }, defaultAngle: PI / 8, draw: 'F' }, // fern
];

const MAX_STRING_LEN = 200_000;

function expand(def: LSystem, generations: number): string {
  let s = def.axiom;
  for (let g = 0; g < generations; g++) {
    let next = '';
    for (const ch of s) {
      next += def.rules[ch] ?? ch;
      if (next.length > MAX_STRING_LEN) {
        next = next.slice(0, MAX_STRING_LEN);
        break;
      }
    }
    s = next;
  }
  return s;
}

function renderLSystem(config: FractalConfig, width: number, height: number, pixels: Pixels): void {
  const palette = generatePalette(config.palette);
  fillBackground(pixels, palette[0], 0.1);
  const def = L_SYSTEMS[Math.floor(((config.seed.cReal + 2) / 4) * L_SYSTEMS.length) % L_SYSTEMS.length];
  const str = expand(def, Math.min(Math.ceil(config.iterations / 100), 7));
  const angle = config.branchAngle > 0.01 ? config.branchAngle : def.defaultAngle;
  const stack: Array<[number, number, number]> = [];
  let tx = 0, ty = 0, th = config.rotation - PI / 2;
  const segs: number[] = [];
  for (const ch of str) {
    if (def.draw.includes(ch)) {
      const nx = tx + dcos(th);
      const ny = ty + dsin(th);
      segs.push(tx, ty, nx, ny);
      tx = nx;
      ty = ny;
      if (segs.length >= 200_000) break; // 50,000 segments, the original's cap
    } else if (ch === '+') th += angle;
    else if (ch === '-') th -= angle;
    else if (ch === '[') stack.push([tx, ty, th]);
    else if (ch === ']') {
      const st = stack.pop();
      if (st) [tx, ty, th] = st;
    }
  }
  if (segs.length) drawSegments(segs, config, palette, 0.08, width, height, pixels);
}

/* -------------------------------------------------------------------------- read */

/** The picture for 32 hash bytes at `size` pixels square, before empty pixels are filled. */
export function renderFractal(hash: Uint8Array, size: number): { pixels: Uint8ClampedArray; darkMode: boolean } {
  const config = extractParameters(hash);
  const pixels = new Uint8ClampedArray(size * size * 4);
  switch (config.fractalType) {
    case 'sierpinski': renderSierpinski(config, size, size, pixels); break;
    case 'lsystem': renderLSystem(config, size, size, pixels); break;
    case 'dragon':
    case 'koch': renderDragon(config, size, size, pixels); break;
    default: renderJulia(config, size, size, pixels); break;
  }
  return { pixels, darkMode: config.background.darkMode };
}

export function fractalHash(bytes: Uint8Array): Artwork {
  const { pixels, darkMode } = renderFractal(sha256(bytes), SIZE);
  const bg = darkMode ? 0x0a : 0xfa;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] === 0) {
      pixels[i - 3] = pixels[i - 2] = pixels[i - 1] = bg;
      pixels[i] = 255;
    }
  }
  return { kind: 'raster', width: SIZE, height: SIZE, scale: 1, pixels };
}
