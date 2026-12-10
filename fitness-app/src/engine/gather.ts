import type { GameLog, LogRecord, SessionLog } from '../types';
import { assessReadiness, type ReadinessResult } from './readiness';
import type { ReadinessLog } from '../types';
import type { ExerciseSession } from './progression';
import { startOfWeek, DAY } from './util';

/** Per-exercise history from session logs, newest first. Only completed sets with reps. */
export function exerciseHistory(logs: LogRecord[]): Record<string, ExerciseSession[]> {
  const out: Record<string, ExerciseSession[]> = {};
  const sessions = logs.filter((l): l is SessionLog => l.kind === 'session')
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const s of sessions) {
    const byEx = new Map<string, ExerciseSession>();
    for (const set of s.sets) {
      if (!set.done || set.reps === null) continue;
      const entry = byEx.get(set.exercise_id) ?? { at: new Date(s.created_at), sets: [] };
      entry.sets.push({ reps: set.reps, load_kg: set.load_kg, rir: set.rir });
      byEx.set(set.exercise_id, entry);
    }
    for (const [id, e] of byEx) (out[id] ??= []).push(e);
  }
  return out;
}

/** Sessions since any to-failure learning set. Uses the session `notes` flag written by logging. */
export function sessionsSinceFailureTest(logs: LogRecord[]): number {
  const sessions = logs.filter((l): l is SessionLog => l.kind === 'session')
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const i = sessions.findIndex((s) => s.sets.some((x) => x.done && x.rir === 0));
  return i === -1 ? sessions.length : i;
}

export function gameStats(logs: LogRecord[], now: Date): { thisWeek: number; lastAt: Date | null } {
  const games = logs.filter((l): l is GameLog => l.kind === 'game' && l.type !== 'shooting');
  const start = startOfWeek(now);
  let last: Date | null = null;
  let thisWeek = 0;
  for (const g of games) {
    const d = new Date(`${g.date}T12:00:00`);
    if (d >= start && d <= now) thisWeek++;
    if (d <= now && (!last || d > last)) last = d;
  }
  return { thisWeek, lastAt: last };
}

export function todaysReadiness(logs: LogRecord[], now: Date): ReadinessResult | null {
  const all = logs.filter((l): l is ReadinessLog => l.kind === 'readiness').sort((a, b) => b.created_at.localeCompare(a.created_at));
  const today = all.find((r) => now.getTime() - new Date(r.created_at).getTime() < DAY && new Date(r.created_at).toDateString() === now.toDateString());
  return today ? assessReadiness(today, all, now) : null;
}

