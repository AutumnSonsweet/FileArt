import type { Reader, Score } from '../../../core/types.ts';
import { type StyleDef, compose } from './compose.ts';
import { ambient } from './styles/ambient.ts';
import { blues } from './styles/blues.ts';
import { bossa } from './styles/bossa.ts';
import { chip } from './styles/chip.ts';
import { guzheng } from './styles/guzheng.ts';
import { lofi } from './styles/lofi.ts';
import { minimal } from './styles/minimal.ts';
import { musicbox } from './styles/musicbox.ts';
import { piano } from './styles/piano.ts';
import { pop } from './styles/pop.ts';
import { synthwave } from './styles/synthwave.ts';

/** To add a style, write a StyleDef in styles/ and list it here. The first is the default. */
export const STYLES: readonly StyleDef[] = [piano, pop, lofi, chip, musicbox, bossa, guzheng, blues, synthwave, minimal, ambient];

export const music: Reader<Score> = {
  styles: STYLES.map(({ id, name }) => ({ id, name })),
  read({ bytes, profile, style }) {
    const def = STYLES.find((s) => s.id === style);
    if (!def) throw new Error(`Unknown music style: ${style}`);
    return compose(bytes, profile, def);
  },
};
