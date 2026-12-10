import { CONFIG } from '../config';
import type { ExerciseLibrary, LogRecord, MemoryKey, Muscle, SessionLog, SorenessLog } from '../types';
import { recoveryHoursFor, type Learned } from './learned';
import { performanceDelta, progressionRate, updateRecoveryHours, updateRirBias } from './learning';
import { estimate1RM, predictReps, type ExerciseSession } from './progression';
import { exerciseHistory } from './gather';
import { DAY } from './util';

export interface MemoryUpdate { key: MemoryKey; value: unknown }

const bestE1rm = (s: ExerciseSession) => Math.max(0, ...s.sets.filter((x) => x.load_kg).map((x) => estimate1RM(x.load_kg!, x.reps, x.rir)));

/**
 * Everything the app learns when a session is finished (rules B, E, H):
 *  - last working load per exercise, and weekly e1RM progression rate
 *  - recovery hours per muscle: compare how he performed now with the prediction from last time,
 *    and use the soreness he reported after that earlier session
 *  - his RIR rating bias, from final to-failure sets
 * Pure: it returns the updates and the caller saves them.
 */
export function learnFromSession(logsBefore: LogRecord[], session: SessionLog, lib: ExerciseLibrary, learned: Learned): MemoryUpdate[] {
  const out: MemoryUpdate[] = [];
  const ex = new Map(lib.exercises.map((e) => [e.id, e]));
  const before = exerciseHistory(logsBefore);
  const after = exerciseHistory([...logsBefore, session]);
  const sessionsBefore = logsBefore.filter((l): l is SessionLog => l.kind === 'session' && l.created_at < session.created_at)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const soreness = logsBefore.filter((l): l is SorenessLog => l.kind === 'soreness');

  const doneByEx = new Map<string, SessionLog['sets']>();
  for (const s of session.sets) if (s.done && s.reps !== null) doneByEx.set(s.exercise_id, [...(doneByEx.get(s.exercise_id) ?? []), s]);

  // Loads and progression
  for (const [id, sets] of doneByEx) {
    const loaded = sets.filter((s) => s.load_kg);
    if (loaded.length) {
      const top = loaded.reduce((a, b) => ((b.load_kg ?? 0) > (a.load_kg ?? 0) ? b : a));
      out.push({ key: `load:${id}`, value: { load_kg: top.load_kg!, reps: top.reps! } });
    }
    const pts = (after[id] ?? []).map((s) => ({ at: s.at, e1rm: bestE1rm(s) })).filter((p) => p.e1rm > 0);
    const rate = progressionRate(pts);
    if (rate !== null) out.push({ key: `progression_rate:${id}`, value: rate });
  }

  // Muscles trained as prime mover in this session
  const muscleExercises = new Map<Muscle, string[]>();
  for (const id of doneByEx.keys()) {
    const e = ex.get(id);
    if (!e || e.type !== 'strength') continue;
    for (const m of e.primary) muscleExercises.set(m, [...(muscleExercises.get(m) ?? []), id]);
  }

  for (const [m, ids] of muscleExercises) {
    const prev = sessionsBefore.find((s) => (new Date(session.created_at).getTime() - new Date(s.created_at).getTime()) <= 7 * DAY
      && s.sets.some((x) => x.done && ex.get(x.exercise_id)?.type === 'strength' && ex.get(x.exercise_id)!.primary.includes(m)));
    if (!prev) continue;
    const rating = soreness.filter((x) => x.session_id === prev.id && x.muscle === m).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.rating;
    if (rating === undefined) continue;

    const deltas: number[] = [];
    for (const id of ids) {
      const prevSessions = before[id];
      if (!prevSessions?.length) continue;
      const prevE = bestE1rm(prevSessions[0]!);
      if (prevE <= 0) continue;
      const sets = (doneByEx.get(id) ?? []).map((s) => ({ reps: s.reps!, load_kg: s.load_kg, rir: s.rir }));
      if (sets.some((s) => s.load_kg && s.rir !== null)) deltas.push(performanceDelta(prevE, sets));
    }
    const cur = recoveryHoursFor(m, learned);
    let next = cur;
    if (deltas.length) next = updateRecoveryHours(cur, deltas.reduce((a, b) => a + b, 0) / deltas.length, rating);
    else if (rating >= CONFIG.dose.recoveryLearn.lengthenIfSorenessAtLeast) next = updateRecoveryHours(cur, 0, rating);
    if (next !== cur) out.push({ key: `recovery_hours:${m}`, value: next });
  }

  // RIR rating bias from to-failure sets
  for (const [id, sets] of doneByEx) {
    const failure = sets.find((s) => s.to_failure);
    const e = ex.get(id);
    if (!failure || !e) continue;
    const normal = sets.filter((s) => !s.to_failure && s.rir !== null && s.load_kg === failure.load_kg);
    const ref = normal[normal.length - 1];
    if (!ref) continue;
    const predicted = ref.reps! + (ref.rir ?? 0); // had he truly had RIR left, failure would be this many reps
    for (const m of e.primary) {
      const cur = learned.rirBias[m] ?? 0;
      out.push({ key: `rir_bias:${m}`, value: updateRirBias(cur, failure.reps!, predicted) });
    }
  }
  return out;
}

export { predictReps };
