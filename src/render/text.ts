import type { TextPiece } from '../core/types.ts';

/** A text piece as plain text: the title, then each paragraph, separated by blank lines. */
export function plainText(piece: TextPiece): string {
  return `${[piece.title, ...piece.paragraphs].join('\n\n')}\n`;
}
