/**
 * Every author FileArt knows: its own themes, ports of open-source projects, and each model's own
 * aesthetic. See src/core/types.ts for the contract and src/authors/fileart for a full example.
 */

import type { Author } from '../core/types.ts';
import { type AuthorInfo, describe } from './catalog.ts';
import { claudeFable52 } from './claude-fable-5-2/index.ts';
import { claudeOpus55 } from './claude-opus-5-5/index.ts';
import { fileart } from './fileart/index.ts';
import { opensource } from './opensource/index.ts';

export const AUTHORS: readonly Author[] = [fileart, opensource, claudeOpus55, claudeFable52];

export function findAuthor(id: string): Author {
  const author = AUTHORS.find((a) => a.id === id);
  if (!author) throw new Error(`Unknown author: ${id}`);
  return author;
}

/** The authors and their styles as plain data, for the page. */
export const CATALOG: readonly AuthorInfo[] = describe(AUTHORS);
