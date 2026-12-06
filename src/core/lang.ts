import type { Localized } from './types.ts';

/** A string in every language FileArt speaks. */
export const L = (zh: string, en: string): Localized => ({ zh, en });
