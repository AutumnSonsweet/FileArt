import type { Author } from '../../core/types.ts';
import { FILEART_ID, FILEART_VERSION } from './about.ts';
import { image } from './image/index.ts';
import { music } from './music/index.ts';
import { text } from './text/index.ts';

/** FileArt's own themes. They belong to no model; models help make them better. */
export const fileart: Author = {
  id: FILEART_ID,
  kind: 'builtin',
  name: 'FileArt',
  version: FILEART_VERSION,
  music,
  image,
  text,
};
