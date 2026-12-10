import { CONFIG } from '../config';
import { weekday } from './util';
import type { TrainingState } from './tracking';

export interface WeeklyNeeds {
  strengthPriority: boolean; // Thursday or later and under 2 strength days
  strengthNeed: number; // 0 to 1
  aerobicNeed: number; // 0 to 1, how far behind the week
  shortfall30: boolean; // more than 30 percent short by day 5
  offerSnacksNotLongSession: boolean;
  vigorousShare: number;
  vigorousBehind: boolean;
}

/** Rules A. The week runs Monday to Sunday. */
export function weeklyNeeds(state: TrainingState): WeeklyNeeds {
  const w = CONFIG.weekly;
  const day = weekday(state.now);
  const strengthNeed = Math.max(0, (w.strengthDaysMin - state.strengthDaysThisWeek) / w.strengthDaysMin);
  const strengthPriority = day >= w.strengthPriorityFromWeekday && state.strengthDaysThisWeek < w.strengthDaysMin;

  // Expected progress through the week by today (before today's session)
  const expected = w.mvpaTargetMin * Math.min(1, (day - 1) / 7);
  const shortOfExpected = expected > 0 ? Math.max(0, (expected - state.modEquivThisWeek) / expected) : 0;
  const shortOfWeek = Math.max(0, (w.mvpaTargetMin - state.modEquivThisWeek) / w.mvpaTargetMin);
  const shortfall30 = day >= w.shortfallCheckDay && shortOfExpected > w.shortfallOfferSnacksFraction;

  const vigorousShare = state.modEquivThisWeek > 0 ? (state.vigorousThisWeek * w.vigorousMinuteWeight) / state.modEquivThisWeek : 0;
  return {
    strengthPriority, strengthNeed: strengthPriority ? Math.max(strengthNeed, 0.8) : strengthNeed,
    aerobicNeed: Math.max(shortOfWeek * 0.7, shortOfExpected), shortfall30,
    offerSnacksNotLongSession: shortfall30, vigorousShare,
    vigorousBehind: state.modEquivThisWeek > 0 && vigorousShare < w.vigorousShareTarget,
  };
}

/** Learning (rules A): IF the monthly fitness proxy plateaus 8+ weeks THEN raise interval frequency 1 to 2. */
export function plateaued(points: { at: Date; value: number }[], weeks = CONFIG.weekly.plateauWeeksRaiseIntervals): boolean {
  if (points.length < 2) return false;
  const sorted = [...points].sort((a, b) => a.at.getTime() - b.at.getTime());
  const last = sorted[sorted.length - 1]!;
  const cutoff = last.at.getTime() - weeks * 7 * 86_400_000;
  const window = sorted.filter((p) => p.at.getTime() >= cutoff);
  const oldest = sorted[0]!;
  if (last.at.getTime() - oldest.at.getTime() < weeks * 7 * 86_400_000 * 0.9) return false; // not enough history yet
  const best = Math.max(...window.slice(0, -1).map((p) => p.value), -Infinity);
  return last.value <= best * 1.01;
}

/** Spread plans: IF completion falls below 60 percent over 3 weeks THEN default back to single sessions. */
export function spreadStillWorks(boutsPlanned: number, boutsDone: number): boolean {
  if (boutsPlanned === 0) return true;
  return boutsDone / boutsPlanned >= CONFIG.spread.fallbackCompletionRate;
}
