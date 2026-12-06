import { L } from '../../core/lang.ts';
import type { TextReader } from '../../core/types.ts';
import { type Grammar, decode, encode } from '../fileart/text/codec.ts';
import { draftEn } from './draft-en.ts';
import { draftZh } from './draft-zh.ts';

/** The weaver's draft, once in Chinese and once in English. */
export const DRAFTS: readonly { id: string; grammar: Grammar }[] = [
  { id: 'draft-zh', grammar: draftZh },
  { id: 'draft-en', grammar: draftEn },
];

export const text: TextReader = {
  styles: DRAFTS.map(({ id, grammar }) => ({ id, name: L('Claude Fable 5.2', 'Claude Fable 5.2'), lang: grammar.lang })),
  read({ bytes, style }) {
    const found = DRAFTS.find((d) => d.id === style);
    if (!found) throw new Error(`Unknown text style: ${style}`);
    return { ...encode(found.grammar, bytes), lang: found.grammar.lang };
  },
  decode(text) {
    for (const { id, grammar } of DRAFTS) {
      const bytes = decode(grammar, text);
      if (bytes) return { bytes, style: id };
    }
    return null;
  },
};
