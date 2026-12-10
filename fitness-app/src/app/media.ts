import imageMap from '../../data/image_map.json';

const IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
// "Under 4 minutes" filter, as given in the brief. Could not be tested from the build machine.
const UNDER_4_MIN = 'EgIYAQ%253D%253D';

type MapEntry = { id: string; n: number } | null;
const map = imageMap as Record<string, MapEntry>;

/** free-exercise-db frames for an exercise, or an empty list when there is no good match. */
export function imageUrls(exerciseId: string): string[] {
  const m = map[exerciseId];
  if (!m) return [];
  return Array.from({ length: m.n }, (_, i) => `${IMG_BASE}${m.id}/${i}.jpg`);
}

export const shortDemoSearch = (query: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=${UNDER_4_MIN}`;
export const plainSearch = (query: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

/** Only http(s) links are accepted as pasted clips. */
export function cleanClipUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch { return null; }
}
