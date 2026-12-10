import seed from '../../data/exercises_seed.json';
import type { Exercise, ExerciseLibrary } from '../types';

export const library = seed as unknown as ExerciseLibrary;

/** Checks the seed for broken references. Returns a list of plain-words problems. */
export function validateLibrary(lib: ExerciseLibrary): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const muscles = new Set<string>(lib.muscles);
  for (const e of lib.exercises) {
    if (ids.has(e.id)) problems.push(`Duplicate id: ${e.id}`);
    ids.add(e.id);
    for (const m of [...e.primary, ...e.secondary])
      if (!muscles.has(m)) problems.push(`${e.id}: unknown muscle ${m}`);
    if (e.ankle_stage_min < 0 || e.ankle_stage_min > 4) problems.push(`${e.id}: bad ankle stage`);
    if (e.video_url !== null) problems.push(`${e.id}: seed must not carry a video (only pasted clips count)`);
    if (/\u2014/.test(JSON.stringify(e))) problems.push(`${e.id}: contains an em dash`);
  }
  return problems;
}

export const byId = new Map<string, Exercise>(library.exercises.map((e) => [e.id, e]));

/** All exercises on one ladder, easiest first. Used for double progression. */
export function ladderOf(ladder: string): Exercise[] {
  return library.exercises.filter((e) => e.ladder === ladder).sort((a, b) => a.rung - b.rung);
}
