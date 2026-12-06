/*!
 * Port of fingerprint_randomart() from OpenSSH's sshkey.c
 * (https://github.com/openssh/openssh-portable/blob/master/sshkey.c).
 *
 * Copyright (c) 2000, 2001 Markus Friedl.  All rights reserved.
 * Copyright (c) 2008 Alexander von Gernler.  All rights reserved.
 * Copyright (c) 2010,2011 Damien Miller.  All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions
 * are met:
 * 1. Redistributions of source code must retain the above copyright
 *    notice, this list of conditions and the following disclaimer.
 * 2. Redistributions in binary form must reproduce the above copyright
 *    notice, this list of conditions and the following disclaimer in the
 *    documentation and/or other materials provided with the distribution.
 *
 * THIS SOFTWARE IS PROVIDED BY THE AUTHOR ``AS IS'' AND ANY EXPRESS OR
 * IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES
 * OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED.
 * IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY DIRECT, INDIRECT,
 * INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT
 * NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
 * DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
 * THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF
 * THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

/**
 * The "drunken bishop" walk of `ssh-keygen -lv`, over the file's SHA-256 as OpenSSH walks a key's
 * SHA-256 fingerprint. The walk, field, characters and frame are the original's. Changes: the title
 * names the file type and size in bits where OpenSSH names the key type and size, and the text is
 * drawn as a picture, each character centred in its own cell so the grid holds in any font.
 */

import type { Artwork, FileProfile } from '../../core/types.ts';
import { sha256 } from './sha256.ts';

const FLDBASE = 8;
const FLDSIZE_Y = FLDBASE + 1;
const FLDSIZE_X = FLDBASE * 2 + 1;
const AUGMENTATION = ' .o+=*BOX@%&#/^SE';

/** The randomart lines, frame included, exactly as OpenSSH prints them. */
export function randomart(alg: string, digest: Uint8Array, type: string, bits: number): string[] {
  const len = AUGMENTATION.length - 1;
  const field = Array.from({ length: FLDSIZE_X }, () => new Uint8Array(FLDSIZE_Y));
  let x = FLDSIZE_X >> 1;
  let y = FLDSIZE_Y >> 1;
  for (const byte of digest) {
    let input = byte;
    for (let b = 0; b < 4; b++) {
      x += input & 1 ? 1 : -1;
      y += input & 2 ? 1 : -1;
      x = Math.min(Math.max(x, 0), FLDSIZE_X - 1);
      y = Math.min(Math.max(y, 0), FLDSIZE_Y - 1);
      if (field[x][y] < len - 2) field[x][y]++;
      input >>= 2;
    }
  }
  field[FLDSIZE_X >> 1][FLDSIZE_Y >> 1] = len - 1;
  field[x][y] = len;

  // snprintf into a buffer of FLDSIZE_X bytes keeps at most FLDSIZE_X - 1 characters.
  let title = `[${type} ${bits}]`;
  if (title.length > FLDSIZE_X) title = `[${type}]`;
  title = title.slice(0, FLDSIZE_X - 1);
  const hash = `[${alg}]`.slice(0, FLDSIZE_X - 1);
  const border = (label: string) => {
    const left = (FLDSIZE_X - label.length) >> 1;
    return `+${'-'.repeat(left)}${label}${'-'.repeat(FLDSIZE_X - left - label.length)}+`;
  };

  const lines = [border(title)];
  for (let row = 0; row < FLDSIZE_Y; row++) {
    let line = '|';
    for (let col = 0; col < FLDSIZE_X; col++) line += AUGMENTATION[Math.min(field[col][row], len)];
    lines.push(`${line}|`);
  }
  lines.push(border(hash));
  return lines;
}

const CELL_W = 30;
const CELL_H = 48;
const PAD = 36;
const ESCAPE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

export function randomartPicture(bytes: Uint8Array, profile: FileProfile): Artwork {
  const type = (profile.format.ext || 'file').toUpperCase();
  const lines = randomart('SHA256', sha256(bytes), type, bytes.length * 8);
  const cols = FLDSIZE_X + 2;
  const width = cols * CELL_W + PAD * 2;
  const height = lines.length * CELL_H + PAD * 2;
  const glyphs: string[] = [];
  lines.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) {
      const ch = line[col];
      if (ch === ' ') continue;
      const x = PAD + col * CELL_W + CELL_W / 2;
      const y = PAD + row * CELL_H + CELL_H / 2;
      glyphs.push(`<text x="${x}" y="${y}">${ESCAPE[ch] ?? ch}</text>`);
    }
  });
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="#101010"/>` +
    `<g fill="#e6e6e6" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', monospace" font-size="40" text-anchor="middle" dominant-baseline="central">` +
    glyphs.join('') +
    '</g></svg>';
  return { kind: 'svg', width, height, svg };
}
