import { CONFIG } from '../config';
import { clamp } from './util';
import { estimate1RM, predictReps, type LoggedSet } from './progression';

/**
 * Recovery hours (rules B). Shorten by 6 h (floor 24) when he performed as predicted and soreness
 * was 3 or lower. Lengthen by 12 h (ceiling 120) when reps dropped by 2+ or soreness was 6+.
 * `perfDeltaReps` = actual minus predicted reps at the prescribed load.
 */
export function updateRecoveryHours(current: number, perfDeltaReps: number, soreness: number): number {
  const r = CONFIG.dose.recoveryLearn;
  if (perfDeltaReps <= -r.lengthenIfRepDrop || soreness >= r.lengthenIfSorenessAtLeast)
    return clamp(current + r.lengthenHours, r.floorHours, r.ceilingHours);
  if (perfDeltaReps >= 0 && soreness <= r.shortenIfSorenessAtMost)
    return clamp(current - r.shortenHours, r.floorHours, r.ceilingHours);
  return current;
}

/** Average of actual minus predicted reps across a muscle's sets, using last known e1RM. */
export function performanceDelta(prevE1rm: number, sets: LoggedSet[]): number {
  const usable = sets.filter((s) => s.load_kg && s.rir !== null);
  if (!usable.length) return 0;
  const deltas = usable.map((s) => s.reps - predictReps(prevE1rm, s.load_kg!, s.rir!));
  return deltas.reduce((a, b) => a + b, 0) / deltas.length;
}

/**
 * RIR rating bias (rules E). After a to-technical-failure set on a safe exercise, compare actual reps
 * to what his stated RIR predicted. Positive bias means he can do more than he says. Smoothed.
 */
export function updateRirBias(current: number, actualReps: number, predictedReps: number): number {
  const a = CONFIG.learn.rirBiasAlpha;
  return (1 - a) * current + a * (actualReps - predictedReps);
}

export const rirRatingsAreConservative = (bias: number) => bias >= CONFIG.home.rirBiasSurpriseReps;

/** Weekly change in estimated 1RM, least squares slope. Needs at least 2 points. */
export function progressionRate(points: { at: Date; e1rm: number }[]): number | null {
  if (points.length < 2) return null;
  const t0 = Math.min(...points.map((p) => p.at.getTime()));
  const xs = points.map((p) => (p.at.getTime() - t0) / (7 * 86_400_000));
  const ys = points.map((p) => p.e1rm);
  const n = points.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  if (den === 0) return null;
  return xs.reduce((a, x, i) => a + (x - mx) * (ys[i]! - my), 0) / den;
}

/**
 * Caveats rule: IF e1RM rises at 4 to 6 sets per muscle, do not add volume. IF it stalls 6 to 8 weeks
 * with good readiness, add 2 sets per muscle per week. Returns the extra weekly sets to try.
 */
export function suggestExtraSets(
  weeksOfData: number, ratePerWeek: number | null, goodReadinessShare: number,
): number {
  const [minW] = CONFIG.learn.stallWeeksAddSets;
  if (ratePerWeek === null || weeksOfData < minW) return 0;
  const stalled = ratePerWeek <= 0.001;
  return stalled && goodReadinessShare >= CONFIG.learn.minReadinessForStallRule ? CONFIG.learn.addSetsOnStall : 0;
}

/** Fatigue flag (rules D): effort 1+ above target for the same pace on 2 sessions in a row. */
export function effortRunningHigh(efforts: { actual: number; target: number }[]): boolean {
  const n = CONFIG.intensity.effortFlagSessions;
  const recent = efforts.slice(-n);
  return recent.length === n && recent.every((e) => e.actual - e.target > CONFIG.intensity.effortFlagMargin);
}

/** 4x4 pacing (rules D). */
export function adjustFourByFour(effortBeforeMinute3OfRep1: number | null, effortEndOfRep4: number | null):
  'ease_pace_now' | 'raise_pace_next' | 'keep' {
  if (effortBeforeMinute3OfRep1 !== null && effortBeforeMinute3OfRep1 >= 9) return 'ease_pace_now';
  if (effortEndOfRep4 !== null && effortEndOfRep4 <= 7) return 'raise_pace_next';
  return 'keep';
}

export { estimate1RM };
