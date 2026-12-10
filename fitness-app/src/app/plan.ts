import { library } from '../data/library';
import {
  ankleBlockDue, ankleBlockStats, buildPlan, computeTrainingState, daysBelowMean, decideDeload, exerciseHistory,
  gameStats, returnFactor, sessionsSinceFailureTest, spreadCompletion, todaysReadiness,
  type Plan, type ReadinessResult,
} from '../engine';
import { CONFIG } from '../config';
import type { ReadinessLog } from '../types';
import type { App, TodayPrefs } from './state';

export interface TodayResult { plan: Plan; readiness: ReadinessResult | null }

/** Gathers everything from saved data and asks the engine for today's plan. */
export function planForToday(app: App, prefs: TodayPrefs, now = new Date()): TodayResult {
  const { logs, learned } = app;
  const state = computeTrainingState(logs, library, now);
  const readiness = todaysReadiness(logs, now);
  const ankle = ankleBlockStats(logs, library, now);
  const games = gameStats(logs, now);
  const readinessLogs = logs.filter((l): l is ReadinessLog => l.kind === 'readiness');
  const first = logs.length ? new Date(logs.map((l) => l.created_at).sort()[0]!) : null;
  const completion = spreadCompletion(logs, now);

  const plan = buildPlan({
    lib: library, now, context: prefs.context, minutes: prefs.minutes, format: prefs.format, readiness, heat: prefs.heat,
    state, learned, history: exerciseHistory(logs),
    deload: decideDeload({
      now, lastDeloadAt: state.lastDeloadAt, firstLogAt: first, e1rmDrops: 0,
      lowReadinessDays: daysBelowMean(readinessLogs, now), effortAboveTargetConsistently: false, persistentJointPain: false,
    }),
    ret: returnFactor(state.lastSessionAt, now),
    ankleBlockDue: ankleBlockDue(learned.ankleStatus, ankle.blocksThisWeek, ankle.daysSince),
    sessionsSinceFailureTest: sessionsSinceFailureTest(logs),
    spreadStillWorks: completion === null || completion >= CONFIG.spread.fallbackCompletionRate,
    gamesPlayedThisWeek: games.thisWeek, lastGameAt: games.lastAt,
  });
  return { plan, readiness };
}
