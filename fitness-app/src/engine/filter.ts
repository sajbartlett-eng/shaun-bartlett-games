import type { EquipmentInventory, Exercise, ExerciseLibrary, Muscle, PlanContext, AnkleStage } from '../types';
import { ankleAllows } from './ankle';
import type { BasketballConstraints } from './basketball';
import { canUseDumbbells, needMet } from './equipment';
import type { HeatAdjustment } from './heat';

export interface FilterCtx {
  context: PlanContext;
  equipment: EquipmentInventory;
  ankleStage: AnkleStage;
  bb: BasketballConstraints;
  heat: HeatAdjustment;
}

const LOWER: Muscle[] = ['quads', 'glutes', 'hamstrings', 'calves', 'adductors'];
export const isLowerStrength = (e: Exercise) => e.type === 'strength' && e.primary.some((m) => LOWER.includes(m));
export const isPlyo = (e: Exercise) => e.type === 'power' && (e.patterns.includes('jump') || e.patterns.includes('power') && e.primary.some((m) => LOWER.includes(m)))
  || e.ladder === 'hop';
const OUTDOOR = new Set(['walk_z2', 'run_z2', 'brisk_walk_snack', 'sprint_intervals', 'court_conditioning']);
export const isOutdoor = (e: Exercise) => OUTDOOR.has(e.id);

/** Can this exercise be done in this context with this equipment, ankle stage, basketball week and heat? */
export function allowed(e: Exercise, c: FilterCtx): boolean {
  if (!ankleAllows(e, c.ankleStage)) return false;
  if (c.context === 'gym') {
    if (!e.contexts.includes('gym')) return false;
  } else if (c.context === 'office') {
    if (!e.contexts.includes('none') || !e.office_ok) return false;
  } else {
    const bodyweight = e.contexts.includes('none');
    const db = e.contexts.includes('dumbbell') && canUseDumbbells(c.equipment);
    if (!bodyweight && !db) return false;
    if (!e.needs.every((n) => needMet(c.equipment, n))) return false;
  }
  if (c.bb.active) {
    if (!c.bb.heavyLowerAllowed && isLowerStrength(e)) return false;
    if (c.bb.upperOnlyToday && (isLowerStrength(e) || isPlyo(e))) return false;
    if (!c.bb.plyoAllowed && isPlyo(e)) return false;
    if (!c.bb.intervalsAllowed && e.type === 'interval') return false;
  }
  if (!c.heat.outdoorOk && isOutdoor(e)) return false;
  return true;
}

export const availablePool = (lib: ExerciseLibrary, c: FilterCtx) => lib.exercises.filter((e) => allowed(e, c));

/**
 * Substitution rule: IF the wanted exercise is not available, THEN take the same-pattern exercise
 * at the nearest difficulty rung (same ladder first).
 */
export function substitute(wanted: Exercise, pool: Exercise[]): Exercise | null {
  if (pool.some((e) => e.id === wanted.id)) return wanted;
  const rank = (e: Exercise) => {
    const sameLadder = e.ladder === wanted.ladder ? 0 : 100;
    const samePattern = e.patterns.some((p) => wanted.patterns.includes(p)) ? 0 : 1000;
    return samePattern + sameLadder + Math.abs(e.rung - wanted.rung);
  };
  const cands = pool.filter((e) => e.type === wanted.type && e.patterns.some((p) => wanted.patterns.includes(p)));
  cands.sort((a, b) => rank(a) - rank(b));
  return cands[0] ?? null;
}
