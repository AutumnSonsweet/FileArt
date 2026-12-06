/** Split a list written as whitespace-separated words. */
export const zhWords = (list: string): string[] => list.trim().split(/\s+/);

/** Split a list written as `|`-separated phrases. */
export const enWords = (list: string): string[] => list.split('|').map((s) => s.trim());
