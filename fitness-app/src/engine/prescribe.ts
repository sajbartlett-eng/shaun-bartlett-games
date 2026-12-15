import { CONFIG } from '../config';
import type { Exercise } from '../types';
import { isTimed } from './progression';

export interface PlanItem {
  kind: 'strength' | 'power' | 'cardio' | 'ankle' | 'mobility';
  exercise_id: string;
  name: string;
  sets: number;
  reps: [number, number] | null;
  unit: 'reps' | 'seconds' | 'minutes';
  rir: number | null;
  effort: number; // 1 to 10
  effort_cue: string;
  tempo: string | null;
  rest_s: number;
  load_kg: number | null;
  load_note: string | null;
  cue: string;
  talk_test: string | null;
  minutes: number | null; // cardio duration
  hr_target: [number, number] | null; // only shown when the device setting is on
  est_min: number;
  counts_toward_sets: boolean;
  jump_contacts: number;
  to_failure_last_set: boolean; // learning aid for his RIR rating, safe exercises only
  note: string | null;
  why?: string; // one plain sentence: what this exercise is doing for him today
}

export function effortFromRir(rir: number): number {
  const t = CONFIG.planner.rirToEffort;
  return t[Math.min(Math.max(Math.round(rir), 0), t.length - 1)]!;
}

/** Plain-words cue for how hard to go. */
export function effortCue(rir: number | null, kind: PlanItem['kind']): string {
  if (kind === 'power') return 'Fast and crisp. Stop before the reps slow down.';
  if (rir === null) return 'Comfortable and smooth.';
  if (rir <= 0) return 'Go until you cannot do another good rep.';
  if (rir === 1) return 'Stop with 1 good rep left.';
  return `Stop with ${Math.round(rir)} good reps left.`;
}

export function restSeconds(ex: Exercise): number {
  const compound = ex.primary.length + ex.secondary.length >= 3
    || ex.patterns.some((p) => p === 'squat' || p === 'hinge' || p === 'lunge');
  return compound ? CONFIG.planner.restCompoundSec : CONFIG.planner.restIsolationSec;
}

/** Minutes for sets of an exercise: work plus rest, no rest after the last set. */
export function estimateMinutes(ex: Exercise, sets: number, repsMid: number, restS: number): number {
  const work = (isTimed(ex) ? repsMid : CONFIG.planner.workSetSec) * (ex.per_side ? 2 : 1);
  const total = sets * work + Math.max(0, sets - 1) * restS;
  return Math.round((total / 60) * 2) / 2 || 0.5;
}

const SAFE_FAILURE = new Set(['push_up', 'incline_push_up', 'machine_chest_press', 'chest_supported_row_machine', 'db_curl', 'one_arm_db_row']);
export const safeForFailure = (ex: Exercise) => SAFE_FAILURE.has(ex.id);
