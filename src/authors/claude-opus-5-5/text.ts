import { L } from '../../core/lang.ts';
import type { TextReader } from '../../core/types.ts';
import { decode, encode, type Notebook } from './notebook.ts';
import { english } from './notebook-en.ts';
import { chinese } from './notebook-zh.ts';

/** The same night at the microscope, kept once in Chinese and once in English. */
const NOTEBOOKS: readonly { id: string; nb: Notebook }[] = [
  { id: 'notebook-zh', nb: chinese },
  { id: 'notebook-en', nb: english },
];

export const text: TextReader = {
  styles: NOTEBOOKS.map(({ id, nb }) => ({ id, name: L('Claude Opus 5.5', 'Claude Opus 5.5'), lang: nb.lang })),
  read({ bytes, style }) {
    const found = NOTEBOOKS.find((n) => n.id === style);
    if (!found) throw new Error(`Unknown text style: ${style}`);
    return { ...encode(found.nb, bytes), lang: found.nb.lang };
  },
  decode(text) {
    for (const { id, nb } of NOTEBOOKS) {
      const bytes = decode(nb, text);
      if (bytes) return { bytes, style: id };
    }
    return null;
  },
};
