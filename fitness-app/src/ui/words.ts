import type { Muscle } from '../types';
import type { PlanItem } from '../engine';
import { plain, repWord } from '../data/plain';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const MUSCLE_WORD: Record<Muscle, string> = {
  quads: 'Front of thighs', glutes: 'Glutes', hamstrings: 'Back of thighs', adductors: 'Inner thighs', calves: 'Calves',
  chest: 'Chest', upper_back_lats: 'Upper back and lats', front_delts: 'Front of shoulders', side_delts: 'Side of shoulders',
  rear_delts: 'Back of shoulders', biceps: 'Biceps', triceps: 'Triceps', trunk: 'Core', rotator_cuff: 'Shoulder stabilisers',
  forearms_grip: 'Grip and forearms', tibialis_peroneals: 'Shins and outer ankle',
};
export const muscleWord = (m: Muscle) => MUSCLE_WORD[m];

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function restWords(s: number): string {
  if (s <= 0) return '';
  if (s < 60) return `${s} seconds`;
  const m = s / 60;
  return `${Number.isInteger(m) ? m : m.toFixed(1)} min`;
}

/** "3 sets of 8 to 12 reps", "2 sets of 5 to 10 seconds each side", "20 min". */
export function doseWords(it: PlanItem): string {
  if (it.unit === 'minutes') return it.sets > 1 ? `${it.sets} rounds of ${it.minutes} min` : `${it.minutes} min`;
  const lo = it.reps?.[0] ?? 0, hi = it.reps?.[1] ?? 0;
  const reps = it.reps ? (lo === hi ? `${lo}` : `${lo} to ${hi}`) : '';
  const side = plain(it.exercise_id).side ? ' each side' : '';
  if (it.unit === 'seconds') return `${plural(it.sets, 'set')} of ${reps} seconds${side}`;
  return `${plural(it.sets, 'set')} of ${reps} ${repWord(it.exercise_id, hi)}${side}`;
}

export function loadWords(it: PlanItem, perHand: boolean): string | null {
  if (it.load_kg === null) return null;
  return `${it.load_kg} kg${perHand ? ' in each hand' : ''}`;
}

export const modeWords: Record<string, string> = {
  normal: 'Normal day', reduced: 'Lighter day: a bit low, so one extra rep in reserve and one set fewer on each move',
  minimum: 'Easy day: you are running low', deload: 'Easy week: about half the sets so your body catches up',
};

export const bandWords: Record<string, string> = {
  normal: 'Good to go', reduced: 'A bit low, so today is a little lighter', minimum: 'Running low, so today is gentle',
};
