import { CONFIG } from '../config';
import type { ReadinessLog } from '../types';
import { DAY, mean, sd } from './util';

export type ReadinessBand = 'normal' | 'reduced' | 'minimum';

/** Sum of the four 1 to 5 items: sleep, soreness (5 = none), stress (5 = low), energy. 4 to 20. */
export const readinessScore = (r: Pick<ReadinessLog, 'sleep' | 'soreness' | 'stress' | 'energy'>) =>
  r.sleep + r.soreness + r.stress + r.energy;

export interface ReadinessResult {
  band: ReadinessBand;
  score: number;
  usedPersonalBaseline: boolean;
  setsCutPerExercise: number;
  extraRir: number;
}

/**
 * Rules H. With fewer than 14 entries use fixed thresholds (16+, 11 to 15, 10 or less).
 * With 14 or more, compare to his 28 day mean and SD.
 */
export function assessReadiness(today: ReadinessLog, history: ReadinessLog[], now: Date): ReadinessResult {
  const c = CONFIG.readiness;
  const score = readinessScore(today);
  const cutoff = now.getTime() - c.rollingWindowDays * DAY;
  const past = history.filter((h) => h.id !== today.id && new Date(h.created_at).getTime() >= cutoff).map(readinessScore);
  const personal = past.length >= c.minEntriesForPersonalBaseline;
  let band: ReadinessBand;
  if (personal) {
    const m = mean(past), s = sd(past);
    band = score >= m ? 'normal' : score >= m - s ? 'reduced' : 'minimum';
  } else {
    band = score >= c.fixedThresholds.normalMin ? 'normal' : score >= c.fixedThresholds.reducedMin ? 'reduced' : 'minimum';
  }
  return {
    band, score, usedPersonalBaseline: personal,
    setsCutPerExercise: band === 'reduced' ? c.reducedSetCutPerExercise : 0,
    extraRir: band === 'reduced' ? c.reducedExtraRir : 0,
  };
}

/** Days in the recent window where readiness sat below his mean (deload trigger input). */
export function daysBelowMean(history: ReadinessLog[], now: Date, windowDays = 10): number {
  const all = history.map(readinessScore);
  if (all.length < CONFIG.readiness.minEntriesForPersonalBaseline) return 0;
  const m = mean(all);
  const cutoff = now.getTime() - windowDays * DAY;
  return history.filter((h) => new Date(h.created_at).getTime() >= cutoff && readinessScore(h) < m).length;
}
