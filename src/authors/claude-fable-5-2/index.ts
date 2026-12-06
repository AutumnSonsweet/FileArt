import type { Author } from '../../core/types.ts';
import { image } from './image.ts';
import { music } from './music.ts';
import { text } from './text.ts';

/**
 * Claude Fable 5.2's own aesthetic, written from docs/model-brief.md: one handwoven cloth, seen
 * hanging from its rod, heard as the song of the loom that made it, and read as the weaver's draft.
 */
export const claudeFable52: Author = {
  id: 'claude-fable-5.2',
  kind: 'model',
  name: 'Claude Fable 5.2',
  version: '0.2.0',
  music,
  image,
  text,
};
