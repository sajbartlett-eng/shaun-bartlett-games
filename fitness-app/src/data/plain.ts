import plainJson from '../../data/plain_words.json';

export interface Plain { what: string; how: string[]; side?: boolean; rep?: string }
const table = plainJson as Record<string, Plain>;

/** Plain-words help for an exercise. Falls back to the short cue so nothing is ever blank. */
export function plain(id: string, fallbackCue = ''): Plain {
  return table[id] ?? { what: fallbackCue, how: fallbackCue ? [fallbackCue] : [] };
}
export const hasPlain = (id: string) => id in table;

/** "rep", "alphabet", "jump", with a plural when n is not 1. */
export function repWord(id: string, n = 2): string {
  const w = table[id]?.rep ?? 'rep';
  if (n === 1) return w;
  if (/(ch|sh|s|x)$/.test(w)) return `${w}es`;
  if (w.endsWith('second hold')) return `${w}s`;
  return `${w}s`;
}
