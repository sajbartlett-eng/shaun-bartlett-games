import imageMap from '../../data/image_map.json';
import demoData from '../../data/demos.json';

const IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
// "Under 4 minutes" filter, as given in the brief. Checked: results top out under 4 minutes.
const UNDER_4_MIN = 'EgIYAQ%253D%253D';

type MapEntry = { id: string; n: number } | null;
const map = imageMap as Record<string, MapEntry>;

type Media = { file: string; credit: string; note?: string; secs?: number };
type DemoEntry = { image?: Media; image_note?: string; video?: Media; suggest?: { yt: string; title: string; secs: number } };
const demos = demoData as Record<string, DemoEntry>;

/** Picture frames for an exercise: free-exercise-db first, else a bundled wger picture. Empty when there is no good match. */
export function imageUrls(exerciseId: string): string[] {
  const m = map[exerciseId];
  if (m) return Array.from({ length: m.n }, (_, i) => `${IMG_BASE}${m.id}/${i}.jpg`);
  const own = demos[exerciseId]?.image;
  return own ? [own.file] : [];
}

/** Who made the picture, and a note when it shows a close variation rather than the exact move. */
export function imageInfo(exerciseId: string): { credit: string; note?: string } | null {
  if (map[exerciseId]) return { credit: 'Pictures from the free-exercise-db project.', note: demos[exerciseId]?.image_note };
  const own = demos[exerciseId]?.image;
  return own ? { credit: own.credit, note: own.note } : null;
}

/** A short, open-licence video stored with the app (plays only when tapped). */
export function demoVideo(exerciseId: string): (Media & { poster: string }) | null {
  const v = demos[exerciseId]?.video;
  return v ? { ...v, poster: v.file.replace('/vid/', '/poster/').replace(/\.mp4$/, '.jpg') } : null;
}

/** A short YouTube clip picked automatically by the build script. He has not checked it. */
export function suggestedClip(exerciseId: string): { url: string; title: string; secs: number } | null {
  const s = demos[exerciseId]?.suggest;
  return s ? { url: `https://www.youtube.com/watch?v=${s.yt}`, title: s.title, secs: s.secs } : null;
}

export const clipLength = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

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
