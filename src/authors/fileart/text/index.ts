import type { TextReader } from '../../../core/types.ts';
import { type Genre, decode, encode, genre } from './codec.ts';
import { abstract } from './genres/abstract.ts';
import { aiessay } from './genres/aiessay.ts';
import { aiwriting } from './genres/aiwriting.ts';
import { apology } from './genres/apology.ts';
import { clickbait } from './genres/clickbait.ts';
import { crazy } from './genres/crazy.ts';
import { dating } from './genres/dating.ts';
import { essay } from './genres/essay.ts';
import { fivestar } from './genres/fivestar.ts';
import { flattery } from './genres/flattery.ts';
import { horoscope } from './genres/horoscope.ts';
import { jargon } from './genres/jargon.ts';
import { linkedin } from './genres/linkedin.ts';
import { listing } from './genres/listing.ts';
import { mars } from './genres/mars.ts';
import { memo } from './genres/memo.ts';
import { moments } from './genres/moments.ts';
import { pitch } from './genres/pitch.ts';
import { simp } from './genres/simp.ts';
import { speech } from './genres/speech.ts';
import { tautology } from './genres/tautology.ts';
import { weekly } from './genres/weekly.ts';
import { wenyan } from './genres/wenyan.ts';
import { wine } from './genres/wine.ts';
import { xhs } from './genres/xhs.ts';
import { yearend } from './genres/yearend.ts';

/** To add a genre, write a Grammar in genres/ and list it here. The page offers each in its own language. */
export const GENRES: readonly Genre[] = [
  genre('speech', '讲话稿', 'Official speech', speech),
  genre('weekly', '大厂周报', 'Weekly report', weekly),
  genre('xhs', '小红书', 'Xiaohongshu post', xhs),
  genre('crazy', '发疯文学', 'Meltdown', crazy),
  genre('wenyan', '文言', 'Classical Chinese', wenyan),
  genre('moments', '鸡汤', 'Life lessons', moments),
  genre('essay', '狗屁不通文章', 'Bullshit essay', essay),
  genre('tautology', '废话文学', 'Tautologies', tautology),
  genre('flattery', '彩虹屁', 'Fan flattery', flattery),
  genre('simp', '舔狗日记', 'Simp diary', simp),
  genre('jargon', '互联网黑话', 'Tech jargon', jargon),
  genre('mars', '非主流', 'Emo 2008', mars),
  genre('yearend', '年终述职', 'Year-end review', yearend),
  genre('dating', '相亲自我介绍', 'Dating profile', dating),
  genre('aiwriting', 'AI 文章', 'AI-speak', aiwriting),
  genre('clickbait', '营销号', 'Clickbait explainer', clickbait),
  genre('memo', '公司备忘录', 'Memo', memo),
  genre('linkedin', '领英帖子', 'LinkedIn post', linkedin),
  genre('horoscope', '星座运势', 'Horoscope', horoscope),
  genre('abstract', '论文摘要', 'Paper abstract', abstract),
  genre('aiessay', '英文 AI 文章', 'AI essay', aiessay),
  genre('pitch', '创业路演', 'Startup pitch', pitch),
  genre('wine', '品酒笔记', 'Wine notes', wine),
  genre('listing', '房产广告', 'Real estate listing', listing),
  genre('apology', '道歉声明', 'Apology statement', apology),
  genre('fivestar', '五星好评', 'Five-star review', fivestar),
];

export const text: TextReader = {
  styles: GENRES.map(({ id, name, grammar }) => ({ id, name, lang: grammar.lang })),
  read({ bytes, style }) {
    const found = GENRES.find((g) => g.id === style);
    if (!found) throw new Error(`Unknown text style: ${style}`);
    return { ...encode(found.grammar, bytes), lang: found.grammar.lang };
  },
  decode(text) {
    for (const { id, grammar } of GENRES) {
      const bytes = decode(grammar, text);
      if (bytes) return { bytes, style: id };
    }
    return null;
  },
};
