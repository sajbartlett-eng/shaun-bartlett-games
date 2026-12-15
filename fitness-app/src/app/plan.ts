import { library } from '../data/library';
import {
  ankleBlockDue, ankleBlockStats, explainPlan, type PlanExplanation, type TrainingState, areaPriorities, areaTrends, buildPlan, buildScorecard, computeTrainingState, daysBelowMean,
  decideDeload, effectiveStage, exerciseHistory, gameStats, returnFactor, sessionsSinceFailureTest, spreadCompletion,
  todaysReadiness, rtbStatus, type Plan, type ReadinessResult, type Scorecard,
} from '../engine';
import { CONFIG } from '../config';
import type { BenchmarkResult, ReadinessLog } from '../types';
import type { App, TodayPrefs } from './state';

export interface TodayResult { plan: Plan; readiness: ReadinessResult | null; state: TrainingState }

function contactBudget(rtb: { start: string; active: boolean } | null, stage: number, used: number, now: Date): number | null {
  const st = rtbStatus(rtb, now, stage as 0 | 1 | 2 | 3 | 4);
  if (st.state !== 'active' || !st.week) return null;
  return Math.max(0, st.week.contacts[1] - used);
}

export const stageNow = (app: App, now = new Date()) =>
  effectiveStage(app.learned.ankleStatus, app.learned.ankleStepBackUntil, now);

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
  const trends = areaTrends(logs.filter((l): l is BenchmarkResult => l.kind === 'benchmark'));
  const priority = areaPriorities(trends, stageNow(app, now));

  const plan = buildPlan({
    lib: library, now, context: prefs.context, minutes: prefs.minutes, format: prefs.format, readiness, heat: prefs.heat,
    state, learned, history: exerciseHistory(logs), areaPriority: priority,
    deload: decideDeload({
      now, lastDeloadAt: state.lastDeloadAt, firstLogAt: first, e1rmDrops: 0,
      lowReadinessDays: daysBelowMean(readinessLogs, now), effortAboveTargetConsistently: false, persistentJointPain: false,
    }),
    ret: returnFactor(state.lastSessionAt, now),
    ankleBlockDue: (priority.balance_ankle ?? 0) >= 1 || ankleBlockDue(learned.ankleStatus, ankle.blocksThisWeek, ankle.daysSince),
    sessionsSinceFailureTest: sessionsSinceFailureTest(logs),
    spreadStillWorks: completion === null || completion >= CONFIG.spread.fallbackCompletionRate,
    gamesPlayedThisWeek: games.thisWeek, lastGameAt: games.lastAt,
    exclude: prefs.swapped ?? [],
    contactBudget: contactBudget(learned.rtb, stageNow(app, now), state.jumpContacts7d, now),
  });
  return { plan, readiness, state };
}

/** Plain-words why for a plan: where the minutes go, the week after today, and advice. */
export function explainToday(app: App, r: TodayResult): PlanExplanation {
  const first = app.logs.length ? Math.min(...app.logs.map((l) => new Date(l.created_at).getTime())) : r.state.now.getTime();
  const days = (r.state.now.getTime() - first) / 86_400_000;
  return explainPlan(r.plan, r.state, library, stageNow(app, r.state.now), app.learned.ankleStatus !== 'cleared', days);
}

export function scorecardNow(app: App, now = new Date()): Scorecard {
  return buildScorecard({ logs: app.logs, lib: library, now, ankleStage: stageNow(app, now), rehab: app.learned.ankleStatus !== 'cleared' });
}
