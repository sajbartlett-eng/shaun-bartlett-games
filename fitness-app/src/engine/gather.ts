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


const REHAB_LADDERS = new Set(['ankle_mob', 'eversion', 'calf', 'balance', 'hop']);

/** Ankle block history from session logs: blocks this calendar week and days since the last one. */
export function ankleBlockStats(logs: LogRecord[], lib: { exercises: { id: string; ladder: string; type: string }[] }, now: Date) {
  const rehab = new Set(lib.exercises.filter((e) => e.type === 'rehab' && REHAB_LADDERS.has(e.ladder)).map((e) => e.id));
  const weekStart = startOfWeek(now);
  let thisWeek = 0;
  let last: Date | null = null;
  for (const l of logs) {
    if (l.kind !== 'session' || !l.sets.some((s) => s.done && rehab.has(s.exercise_id))) continue;
    const at = new Date(l.created_at);
    if (at >= weekStart) thisWeek++;
    if (!last || at > last) last = at;
  }
  return { blocksThisWeek: thisWeek, daysSince: last ? (now.getTime() - last.getTime()) / DAY : null };
}

/** Share of planned bouts completed over the last 3 weeks, or null with no spread history. */
export function spreadCompletion(logs: LogRecord[], now: Date): number | null {
  let planned = 0, done = 0;
  for (const l of logs) {
    if (l.kind !== 'session' || l.format !== 'spread' || l.bouts_planned === null) continue;
    if (now.getTime() - new Date(l.created_at).getTime() > 21 * DAY) continue;
    planned += l.bouts_planned;
    done += l.bouts_done ?? 0;
  }
  return planned === 0 ? null : done / planned;
}
