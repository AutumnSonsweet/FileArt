import type { Author } from '../../core/types.ts';
import { image } from './image.ts';
import { music } from './music.ts';
import { text } from './text.ts';

/**
 * Claude Opus 5.5's own aesthetic, written from docs/model-brief.md: a passacaglia that grows one
 * variation at a time, diatoms under coloured light, and a night's notes at the microscope.
 */
export const claudeOpus55: Author = {
  id: 'claude-opus-5.5',
  kind: 'model',
  name: 'Claude Opus 5.5',
  version: '0.1.0',
  music,
  image,
  text,
};
