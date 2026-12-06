/** Hand-picked palettes. A style picks a few that suit it; the kind of file picks among them. */

export interface Palette {
  bg: string;
  ink: string;
  /** Five colours, roughly from strongest to quietest. */
  colors: readonly [string, string, string, string, string];
  dark: boolean;
}

const p = (bg: string, ink: string, colors: Palette['colors'], dark = false): Palette => ({ bg, ink, colors, dark });

export const PALETTES = {
  bauhaus: p('#efe6d2', '#1c1b1a', ['#d7402b', '#244a9a', '#f0b429', '#1c1b1a', '#e2d3b4']),
  riso: p('#f4efe6', '#222222', ['#ff665e', '#0078bf', '#ffb511', '#00a95c', '#f7a1c4']),
  matisse: p('#f6efe1', '#17213f', ['#e2402f', '#1f3a6e', '#f1a208', '#2a9d8f', '#f2a4a0']),
  tidepool: p('#f3eee3', '#16302d', ['#1f6f6b', '#e07a5f', '#f2cc8f', '#3d405b', '#9cc5a1']),
  desert: p('#f2e4cf', '#3a2a1f', ['#c4553b', '#ec9a3f', '#4f8584', '#2d3047', '#f4c9ae']),
  nordic: p('#eceeee', '#1d2a37', ['#2e4a62', '#c44d4d', '#e5ae4a', '#7fa99b', '#a9bcc6']),
  moss: p('#ebe6d6', '#27352a', ['#4f6d4a', '#c98b4a', '#a3b18a', '#6b4f3a', '#e3c06b']),
  ember: p('#1b191d', '#f1e6d6', ['#e4572e', '#f3a712', '#a8c686', '#669bbc', '#efe1cf'], true),
  midnight: p('#101727', '#e8e2d2', ['#f6bd60', '#f28482', '#84a59d', '#6c8ebf', '#e8e2d2'], true),
  lagoon: p('#0b2a33', '#e2f1e8', ['#2ec4b6', '#ff9f1c', '#cbf3f0', '#ffbf69', '#5d8a8f'], true),
  plum: p('#271c2a', '#f2e3d5', ['#e5989b', '#ffcdb2', '#b5838d', '#7d7593', '#f2e3d5'], true),
  ink: p('#f1ebdf', '#161514', ['#161514', '#a3361f', '#5b5751', '#8d877c', '#cfc6b6']),
  indigo: p('#1d2440', '#efe7d6', ['#efe7d6', '#d9643a', '#9fb3d1', '#e8c26a', '#5a6a99'], true),
  rose: p('#f7ece8', '#3b1f2b', ['#c8325b', '#3b1f2b', '#f0a8a0', '#e9c46a', '#7aa59a']),
} as const;

export type PaletteName = keyof typeof PALETTES;

export function choose(names: readonly PaletteName[], seed: number): Palette {
  return PALETTES[names[(seed >>> 0) % names.length]];
}

export function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex(rgb: readonly number[]): string {
  return `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

/** Linear blend of two colours, t = 0 gives a. */
export function blend(a: string, b: string, t: number): string {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  return toHex(ca.map((v, i) => v + (cb[i] - v) * t));
}

/** Perceived lightness, 0..1. */
export function lightness(hex: string): number {
  const [r, g, b] = hexRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** A smooth ramp through the given stops, sampled at t in 0..1. */
export function ramp(stops: readonly string[], t: number): string {
  if (stops.length === 1) return stops[0];
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return blend(stops[i], stops[i + 1], x - i);
}
