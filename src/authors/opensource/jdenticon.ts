/*!
 * Jdenticon 3.3.0 (https://github.com/dmester/jdenticon), used from its npm package.
 *
 * MIT License
 *
 * Copyright (c) 2014-2024 Daniel Mester Pirttijärvi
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
 * The icon is drawn by Jdenticon itself from the file's SHA-256 in hex, which Jdenticon takes as
 * a ready-made hash.
 */

import { toSvg } from 'jdenticon';
import type { Artwork } from '../../core/types.ts';
import { hex, sha256 } from './sha256.ts';

const SIZE = 512;

export function jdenticon(bytes: Uint8Array): Artwork {
  // An explicit empty configuration keeps a page-wide `jdenticon_config` from changing the icon.
  return { kind: 'svg', width: SIZE, height: SIZE, svg: toSvg(hex(sha256(bytes)), SIZE, {}) };
}
