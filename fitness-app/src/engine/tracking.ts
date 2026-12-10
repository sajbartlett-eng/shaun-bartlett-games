import { CONFIG } from '../config';
import type {
  Exercise, ExerciseLibrary, GameLog, LogRecord, Muscle, SessionLog, SetLog,
} from '../types';
import { DAY, hoursBetween, startOfWeek } from './util';

const W = CONFIG.dose.fractional;
const MUSCLE_SET_TYPES = new Set(['strength', 'rehab']);

/** Fractional sets one set of this exercise adds: prime mover 1.0, synergist 0.5, stabiliser 0. */
export function fractionalPerSet(ex: Exercise): Partial<Record<Muscle, number>> {
  if (!MUSCLE_SET_TYPES.has(ex.type)) return {};
  const out: Partial<Record<Muscle, number>> = {};
  for (const m of ex.secondary) out[m] = Math.max(out[m] ?? 0, W.synergist);
  for (const m of ex.primary) out[m] = W.prime;
  return out;
}

/**
 * Does a logged set count toward weekly sets? Block sessions: any completed set.
 * Spread sessions (snacks): only if logged at 3 RIR or closer (rules C).
 */
export function setCounts(set: SetLog, session: Pick<SessionLog, 'format'>): boolean {
  if (!set.done) return false;
  if (session.format === 'spread') return set.rir !== null && set.rir <= CONFIG.spread.snackStrengthMaxRir;
  return true;
}

/** A hard set is within 0 to 2 RIR. Unknown RIR is treated as hard (safer for recovery). */
export const isHardSet = (set: SetLog) => set.done && (set.rir === null || set.rir <= 2);

/** Moderate-equivalent minutes and vigorous minutes for one cardio entry (1 vigorous min = 2). */
export function aerobicCredit(effort: number, minutes: number): { modEquiv: number; vigorous: number } {
  const c = CONFIG.weekly;
  if (effort >= c.vigorousEffortMin) return { modEquiv: minutes * c.vigorousMinuteWeight, vigorous: minutes };
  if (effort >= c.moderateEffortMin) return { modEquiv: minutes, vigorous: 0 };
  return { modEquiv: 0, vigorous: 0 };
}

/** Basketball credit from rules G: a full-intensity hour is about 30 to 45 vigorous minutes. */
export function gameCredit(g: GameLog): { modEquiv: number; vigorous: number; jumps: number } {
  if (g.type === 'shooting') return { modEquiv: g.duration_min, vigorous: 0, jumps: 0 };
  const [v0, v1] = CONFIG.basketball.gameCountsAs.vigorousMin;
  const [j0, j1] = CONFIG.basketball.gameCountsAs.jumpContacts;
  const vigorous = (g.duration_min / 60) * ((v0 + v1) / 2);
  const jumps = (g.duration_min / 60) * ((j0 + j1) / 2);
  return { modEquiv: vigorous * CONFIG.weekly.vigorousMinuteWeight + (g.duration_min - vigorous), vigorous, jumps };
}

export interface TrainingState {
  now: Date;
  setsDone7d: Partial<Record<Muscle, number>>; // fractional, rolling 7 days
  patternSets7d: Record<string, number>; // whole sets, rolling 7 days
  hoursSinceHard: Partial<Record<Muscle, number>>; // undefined means never or long ago
  modEquivThisWeek: number; // calendar week from Monday
  vigorousThisWeek: number;
  strengthDaysThisWeek: number;
  strengthMinutesThisWeek: number;
  jumpContacts7d: number;
  lastSessionAt: Date | null;
  gamesThisWeek: number;
  lastDeloadAt: Date | null;
  mobilityThisWeek: number; // sessions this calendar week with a mobility exercise done
}

const LOWER_BODY: Muscle[] = ['quads', 'glutes', 'hamstrings', 'calves', 'adductors'];

export function computeTrainingState(
  logs: LogRecord[], lib: ExerciseLibrary, now: Date,
): TrainingState {
  const byId = new Map(lib.exercises.map((e) => [e.id, e]));
  const weekStart = startOfWeek(now);
  const state: TrainingState = {
    now, setsDone7d: {}, patternSets7d: {}, hoursSinceHard: {}, modEquivThisWeek: 0,
    vigorousThisWeek: 0, strengthDaysThisWeek: 0, strengthMinutesThisWeek: 0,
    jumpContacts7d: 0, lastSessionAt: null, gamesThisWeek: 0, lastDeloadAt: null, mobilityThisWeek: 0,
  };
  const strengthDays = new Set<string>();

  for (const rec of logs) {
    const at = new Date(rec.created_at);
    const inWeek = at >= weekStart && at <= now;
    const in7d = now.getTime() - at.getTime() <= 7 * DAY && at <= now;

    if (rec.kind === 'game') {
      const when = new Date(`${rec.date}T12:00:00`);
      if (rec.type !== 'shooting') {
        for (const m of LOWER_BODY) markHard(state, m, when, now);
      }
      if (when >= weekStart && when <= now) {
        const c = gameCredit(rec);
        state.modEquivThisWeek += c.modEquiv;
        state.vigorousThisWeek += c.vigorous;
        state.gamesThisWeek += 1;
      }
      if (now.getTime() - when.getTime() <= 7 * DAY && when <= now) state.jumpContacts7d += gameCredit(rec).jumps;
      continue;
    }
    if (rec.kind !== 'session') continue;

    if (!state.lastSessionAt || at > state.lastSessionAt) state.lastSessionAt = at;
    if (rec.deload && (!state.lastDeloadAt || at > state.lastDeloadAt)) state.lastDeloadAt = at;
    if (in7d) state.jumpContacts7d += rec.jump_contacts;

    let counted = 0;
    for (const set of rec.sets) {
      const ex = byId.get(set.exercise_id);
      if (!ex) continue;
      if (setCounts(set, rec) && in7d) {
        counted++;
        for (const [m, f] of Object.entries(fractionalPerSet(ex)))
          state.setsDone7d[m as Muscle] = (state.setsDone7d[m as Muscle] ?? 0) + (f ?? 0);
        if (MUSCLE_SET_TYPES.has(ex.type))
          for (const p of ex.patterns) state.patternSets7d[p] = (state.patternSets7d[p] ?? 0) + 1;
      }
      if (isHardSet(set) && MUSCLE_SET_TYPES.has(ex.type)) {
        for (const [m, f] of Object.entries(fractionalPerSet(ex)))
          if ((f ?? 0) >= W.synergist) markHard(state, m as Muscle, at, now);
      }
    }
    if (inWeek) {
      if (rec.sets.some((x) => x.done && byId.get(x.exercise_id)?.type === 'mobility')) state.mobilityThisWeek++;
      if (counted > 0 || rec.sets.some((s) => s.done)) {
        strengthDays.add(at.toDateString());
        state.strengthMinutesThisWeek += rec.actual_min ?? 0;
      }
      for (const c of rec.cardio) {
        const credit = aerobicCredit(c.effort, c.minutes);
        state.modEquivThisWeek += credit.modEquiv;
        state.vigorousThisWeek += credit.vigorous;
      }
    }
  }
  state.strengthDaysThisWeek = strengthDays.size;
  return state;
}

function markHard(state: TrainingState, m: Muscle, at: Date, now: Date) {
  if (at > now) return;
  const h = hoursBetween(now, at);
  const prev = state.hoursSinceHard[m];
  if (prev === undefined || h < prev) state.hoursSinceHard[m] = h;
}
