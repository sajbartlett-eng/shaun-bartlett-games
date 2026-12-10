import { CONFIG } from '../config';
import type { EquipmentInventory, Exercise } from '../types';
import { heaviestDumbbell, nextDumbbellUp, nearestDumbbellAtOrBelow } from './equipment';

export interface LoggedSet { reps: number; load_kg: number | null; rir: number | null }
export interface ExerciseSession { at: Date; sets: LoggedSet[] }

/** Epley with RIR added: e1RM = load x (1 + (reps + RIR) / 30)  (rules E). */
export function estimate1RM(loadKg: number, reps: number, rir: number | null): number {
  return loadKg * (1 + (reps + (rir ?? 0)) / CONFIG.home.epleyDivisor);
}

/** Reps he should manage at a load and RIR, given an e1RM and his rating bias (reps). */
export function predictReps(e1rm: number, loadKg: number, rir: number, biasReps = 0): number {
  if (loadKg <= 0) return 0;
  return Math.max(0, CONFIG.home.epleyDivisor * (e1rm / loadKg - 1) - rir + biasReps);
}

/** Does this exercise take a dumbbell load at home? (Dumbbell context without a bodyweight option.) */
export const usesDumbbell = (ex: Exercise) => ex.contexts.includes('dumbbell') && !ex.contexts.includes('none');
export const isBilateral = (ex: Exercise) => !ex.patterns.includes('single_leg');
export const isTimed = (ex: Exercise) => !!ex.tempo && /hold|seconds|metres/.test(ex.tempo);

/** First time with an exercise: a load in the middle of his dumbbell range. He adjusts after set one. */
export function startingLoad(inv: EquipmentInventory): number | null {
  if (!inv.confirmed || inv.dumbbells_kg.length === 0) return null;
  const sorted = [...inv.dumbbells_kg].sort((a, b) => a - b);
  const i = Math.floor((sorted.length - 1) * CONFIG.planner.startingLoadFraction);
  return sorted[i] ?? null;
}

export type LoadDirection = 'raise' | 'lower' | 'keep';
/** RIR-based load selection (rules H): 2 or more reps over plan raises load, 2 or more under lowers it. */
export function autoregulateLoad(actualReps: number, plannedReps: number): LoadDirection {
  if (actualReps - plannedReps >= CONFIG.progression.raiseLoadIfRepsAbovePlanBy) return 'raise';
  if (plannedReps - actualReps >= CONFIG.progression.lowerLoadIfRepsBelowPlanBy) return 'lower';
  return 'keep';
}

export interface Progression {
  exercise: Exercise;
  load_kg: number | null;
  repTarget: [number, number];
  slowTempo: boolean; // use a slower lowering instead of more load
  note: string | null;
}

export interface ProgressionInput {
  ex: Exercise;
  sessions: ExerciseSession[]; // newest first
  inv: EquipmentInventory;
  sameLadder: Exercise[]; // available exercises on the same ladder (any rung)
  gym: boolean;
  loadFraction?: number; // from the missed-session rule
}

const stepLadder = (ex: Exercise, ladder: Exercise[], dir: 1 | -1): Exercise | null => {
  const cands = ladder.filter((e) => e.id !== ex.id && (dir === 1 ? e.rung > ex.rung : e.rung < ex.rung));
  if (!cands.length) return null;
  cands.sort((a, b) => (dir === 1 ? a.rung - b.rung : b.rung - a.rung));
  return cands[0]!;
};

/** Double progression with the dumbbell ladder (rules E). */
export function doubleProgression(inp: ProgressionInput): Progression {
  const { ex, sessions, inv, sameLadder, gym } = inp;
  const range: [number, number] = ex.rep_range ?? [8, 12];
  const [lo, hi] = range;
  const dbLoad = usesDumbbell(ex) && !gym;
  const gymLoad = gym && !ex.contexts.includes('none');
  const loaded = dbLoad || gymLoad;
  const last = sessions[0];

  const base: Progression = { exercise: ex, load_kg: null, repTarget: range, slowTempo: false, note: null };

  if (!last || last.sets.length === 0) {
    if (dbLoad) return { ...base, load_kg: startingLoad(inv), note: startingLoad(inv) ? 'First time: start in the middle of your dumbbells and adjust after set one.' : null };
    return { ...base, note: loaded ? 'First time: pick a weight you can do 8 to 15 times.' : null };
  }

  const lastLoad = last.sets.find((s) => s.load_kg !== null)?.load_kg ?? null;
  const allTop = last.sets.every((s) => s.reps >= hi && (s.rir === null || s.rir >= 1));
  const below = (s: ExerciseSession) => s.sets.some((x) => x.reps < lo);
  const twoBelow = sessions.length >= CONFIG.home.doubleProgressionDropAfterSessions
    && sessions.slice(0, CONFIG.home.doubleProgressionDropAfterSessions).every(below);
  const keepLoad = (l: number | null) => (l === null ? null : l * (inp.loadFraction ?? 1));

  // Too many reps with the heaviest bilateral dumbbell: make it harder another way
  const heaviest = heaviestDumbbell(inv);
  if (dbLoad && isBilateral(ex) && lastLoad !== null && heaviest !== null && lastLoad >= heaviest
    && last.sets.some((s) => s.reps > CONFIG.home.maxBilateralReps)) {
    const uni = sameLadder.find((e) => e.id !== ex.id && e.rung >= ex.rung && e.patterns.includes('single_leg'));
    if (uni) return { ...base, exercise: uni, load_kg: startingLoad(inv), note: `More than ${CONFIG.home.maxBilateralReps} reps with your heaviest dumbbell, so this moves to a one-leg version.` };
    return { ...base, load_kg: lastLoad, slowTempo: true, note: 'Heaviest dumbbell is easy now. Lower for 4 counts and pause at the bottom.' };
  }

  if (allTop) {
    if (dbLoad && lastLoad !== null) {
      const up = nextDumbbellUp(inv, lastLoad);
      if (up !== null) return { ...base, load_kg: up, note: `You hit the top of the range, so go up to ${up} kg.` };
    } else if (gymLoad && lastLoad !== null) {
      return { ...base, load_kg: lastLoad + CONFIG.planner.gymLoadStepKg, note: 'You hit the top of the range, so add a little weight.' };
    }
    const harder = stepLadder(ex, sameLadder, 1);
    if (harder) return { ...base, exercise: harder, load_kg: dbLoad ? (lastLoad !== null ? nearestDumbbellAtOrBelow(inv, lastLoad) ?? startingLoad(inv) : startingLoad(inv)) : null,
      repTarget: harder.rep_range ?? range, note: `Top of the range with nothing heavier to add, so this moves up to ${harder.name}.` };
    return { ...base, load_kg: keepLoad(lastLoad), slowTempo: true, note: 'Nothing harder available. Lower for 4 counts to keep it challenging.' };
  }

  if (twoBelow) {
    if (dbLoad && lastLoad !== null) {
      const sorted = [...inv.dumbbells_kg].sort((a, b) => b - a).filter((w) => w < lastLoad);
      if (sorted[0] !== undefined) return { ...base, load_kg: sorted[0], note: 'Two tough sessions in a row, so step the weight down.' };
    } else if (gymLoad && lastLoad !== null) {
      return { ...base, load_kg: Math.max(0, lastLoad - CONFIG.planner.gymLoadStepKg), note: 'Two tough sessions in a row, so step the weight down.' };
    }
    const easier = stepLadder(ex, sameLadder, -1);
    if (easier) return { ...base, exercise: easier, repTarget: easier.rep_range ?? range, note: `Two tough sessions in a row, so this drops back to ${easier.name}.` };
  }

  return { ...base, load_kg: keepLoad(lastLoad), note: lastLoad !== null ? 'Same weight. Try to add a rep or two.' : 'Same as last time. Try to add a rep or two.' };
}
