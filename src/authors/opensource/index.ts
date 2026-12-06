/**
 * Ports and reimplementations of open-source projects that turn files into sound or pictures, so
 * their results can be set beside FileArt's own. Each style credits its source; docs/opensource.md
 * says for each what was ported, what was redone from the idea and what was changed.
 */

import type { Artwork, Author, Credit, Reader, Score, Style } from '../../core/types.ts';
import { bin2png } from './bin2png.ts';
import { binvis } from './binvis.ts';
import { LOCAL, MODES, chiptunomatic, prepareChiptunomatic } from './chiptunomatic.ts';
import { fractalHash } from './fractal-hash.ts';
import { fractalSound } from './fractal-sound.ts';
import { jdenticon } from './jdenticon.ts';
import { randomartPicture } from './randomart.ts';
import { rawSound } from './raw-sound.ts';

const FRACTAL_HASH: Credit = { name: 'Fractal-Hash', url: 'https://github.com/tyrenker/fractal-hash', license: 'MIT' };

const IMAGE_STYLES: Style[] = [
  {
    id: 'jdenticon',
    name: { zh: 'Jdenticon 图标', en: 'Jdenticon' },
    credit: { name: 'Jdenticon by Daniel Mester Pirttijärvi', url: 'https://github.com/dmester/jdenticon', license: 'MIT' },
  },
  { id: 'fractal-hash', name: { zh: 'Fractal-Hash 分形', en: 'Fractal-Hash' }, credit: FRACTAL_HASH },
  {
    id: 'bin2png',
    name: { zh: 'Bin2PNG 字节像素', en: 'Bin2PNG' },
    credit: { name: 'Bin2PNG by Ingolfur Agustsson', url: 'https://github.com/iagustsson/bin2png', license: '' },
  },
  {
    id: 'binvis',
    name: { zh: 'binvis 希尔伯特曲线', en: 'binvis' },
    credit: { name: 'binvis by Aldo Cortesi', url: 'https://corte.si/posts/visualisation/binvis/', license: '' },
  },
  {
    id: 'randomart',
    name: { zh: 'SSH 指纹随机图', en: 'SSH randomart' },
    credit: { name: 'OpenSSH randomart', url: 'https://github.com/openssh/openssh-portable/blob/master/sshkey.c', license: 'BSD-2-Clause' },
  },
];

const MUSIC_STYLES: Style[] = [
  { id: 'fractal-hash', name: { zh: 'Fractal-Hash 旋律', en: 'Fractal-Hash' }, credit: FRACTAL_HASH },
  {
    id: 'raw',
    name: { zh: '原始字节直放', en: 'Raw bytes' },
    credit: { name: "Audacity's Import Raw Data", url: 'https://manual.audacityteam.org/man/file_menu_import.html#raw_data', license: '' },
  },
  ...(LOCAL
    ? MODES.map(({ id, name }) => ({ id, name, credit: { name: 'Chiptunomatic by Nauja', url: 'https://github.com/Nauja/chiptunomatic', license: 'AGPL-3.0' } }))
    : []),
];

const image: Reader<Artwork> = {
  styles: IMAGE_STYLES,
  read({ bytes, profile, style }) {
    switch (style) {
      case 'jdenticon': return jdenticon(bytes);
      case 'fractal-hash': return fractalHash(bytes);
      case 'bin2png': return bin2png(bytes);
      case 'binvis': return binvis(bytes);
      case 'randomart': return randomartPicture(bytes, profile);
      default: throw new Error(`Unknown style: ${style}`);
    }
  },
};

const music: Reader<Score> = {
  styles: MUSIC_STYLES,
  async prepare(style) {
    if (MODES.some((m) => m.id === style)) await prepareChiptunomatic();
  },
  read({ bytes, profile, style }) {
    if (style === 'fractal-hash') return fractalSound(bytes, profile);
    if (style === 'raw') return rawSound(bytes, profile);
    if (MODES.some((m) => m.id === style)) return chiptunomatic(bytes, profile, style);
    throw new Error(`Unknown style: ${style}`);
  },
};

/** Ports of open-source projects that turn files into sound or pictures, for comparison. */
export const opensource: Author = {
  id: 'opensource',
  kind: 'project',
  name: 'Open source',
  version: '1.0.0',
  music,
  image,
};
