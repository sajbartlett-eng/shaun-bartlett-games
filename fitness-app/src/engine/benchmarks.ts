import { CONFIG } from '../config';
import type { AnkleStage, BenchmarkArea, BenchmarkResult, Side } from '../types';
import { countsForTrend } from './heat';
import { estimate1RM } from './progression';
import { DAY } from './util';

const WEEK = 7 * DAY;

export interface TestDef {
  id: string;
  area: BenchmarkArea;
  label: string;
  unit: string;
  how: string; // plain instructions
  higherBetter: boolean;
  perSide: boolean;
  minStage: AnkleStage; // lowest ankle stage that allows the test
  quick: boolean; // part of the 2 minute check
  withLoad?: boolean; // reps at a load, scored as estimated 1RM
  minChange: number; // smallest change in the unit that counts as real
}

// A starting set. Design choice (rules K), he can change it.
export const TESTS: TestDef[] = [
  { id: 'twelve_min_bike', area: 'aerobic', label: '12 minute bike distance', unit: 'km', how: 'Ride as far as you can in 12 minutes on the same bike and setting each time.', higherBetter: true, perSide: false, minStage: 0, quick: false, minChange: 0.2 },
  { id: 'twelve_min_run', area: 'aerobic', label: '12 minute run distance', unit: 'km', how: 'Run as far as you can in 12 minutes on a flat route you can repeat.', higherBetter: true, perSide: false, minStage: 3, quick: false, minChange: 0.05 },
  { id: 'talk_pace', area: 'aerobic', label: 'Talk-test pace', unit: 'km/h', how: 'Speed where full sentences start to get hard. Use the same activity each time.', higherBetter: true, perSide: false, minStage: 0, quick: true, minChange: 0.3 },
  { id: 'push_up_max', area: 'strength', label: 'Push-ups in one set', unit: 'reps', how: 'As many good push-ups as you can in one set.', higherBetter: true, perSide: false, minStage: 0, quick: true, minChange: 2 },
  { id: 'one_arm_row', area: 'strength', label: 'One-arm row, reps at a set weight', unit: 'reps', how: 'Use the same dumbbell each time. Reps each arm until form breaks. Enter the weight.', higherBetter: true, perSide: false, minStage: 0, quick: false, withLoad: true, minChange: 1 },
  { id: 'rfe_split_squat', area: 'strength', label: 'Rear-foot-elevated split squat, reps at a set weight', unit: 'reps', how: 'Same dumbbell each time. Reps on one leg until form breaks. Enter the weight.', higherBetter: true, perSide: false, minStage: 2, quick: false, withLoad: true, minChange: 1 },
  { id: 'db_rdl', area: 'strength', label: 'Romanian deadlift, reps at a set weight', unit: 'reps', how: 'Same dumbbells each time. Enter the weight in each hand.', higherBetter: true, perSide: false, minStage: 2, quick: false, withLoad: true, minChange: 1 },
  { id: 'broad_jump', area: 'power', label: 'Standing broad jump', unit: 'cm', how: 'Best of three. Measure heel to heel.', higherBetter: true, perSide: false, minStage: 3, quick: true, minChange: 5 },
  { id: 'vertical_jump', area: 'power', label: 'Vertical jump', unit: 'cm', how: 'Best of three, reach height to jump height.', higherBetter: true, perSide: false, minStage: 3, quick: false, minChange: 2 },
  { id: 'sprint_10m', area: 'speed_agility', label: '10 m sprint', unit: 's', how: 'Best of three from a standing start.', higherBetter: false, perSide: false, minStage: 4, quick: false, minChange: 0.03 },
  { id: 'shuttle_5105', area: 'speed_agility', label: '5-10-5 shuttle', unit: 's', how: 'Best of two. Same surface and shoes each time.', higherBetter: false, perSide: false, minStage: 4, quick: false, minChange: 0.1 },
  { id: 'balance_eyes_closed', area: 'balance_ankle', label: 'Balance on one leg, eyes closed', unit: 's', how: 'Near a wall. Time until you touch down or open your eyes, up to 60 seconds.', higherBetter: true, perSide: true, minStage: 1, quick: true, minChange: 3 },
  { id: 'sl_calf_raises', area: 'balance_ankle', label: 'Single-leg calf raises', unit: 'reps', how: 'Straight knee, full range, steady pace, until you cannot finish a rep.', higherBetter: true, perSide: true, minStage: 2, quick: true, minChange: 2 },
  { id: 'side_hop', area: 'balance_ankle', label: 'Side hops in 30 seconds', unit: 'hops', how: 'Hop sideways over a line on one leg for 30 seconds.', higherBetter: true, perSide: true, minStage: 3, quick: false, minChange: 3 },
  { id: 'knee_to_wall', area: 'mobility', label: 'Knee-to-wall distance', unit: 'cm', how: 'Toes to wall distance when your knee can still just touch it, heel down.', higherBetter: true, perSide: true, minStage: 0, quick: true, minChange: 0.5 },
  { id: 'deep_squat_hold', area: 'mobility', label: 'Deep squat hold', unit: 's', how: 'Hold the bottom of a squat with heels down, up to 60 seconds.', higherBetter: true, perSide: false, minStage: 0, quick: false, minChange: 5 },
];

export const AREA_LABEL: Record<BenchmarkArea, string> = {
  aerobic: 'Cardio fitness', strength: 'Strength', power: 'Power', speed_agility: 'Speed and agility',
  balance_ankle: 'Balance and ankle', mobility: 'Mobility',
};
export const AREAS = Object.keys(AREA_LABEL) as BenchmarkArea[];
export const testById = (id: string) => TESTS.find((t) => t.id === id);

/** Tests he can do now at his ankle stage, split into allowed and locked (with the stage that unlocks them). */
export function testsForStage(stage: AnkleStage, quickOnly: boolean) {
  const pool = quickOnly ? TESTS.filter((t) => t.quick) : TESTS;
  return { allowed: pool.filter((t) => t.minStage <= stage), locked: pool.filter((t) => t.minStage > stage) };
}

/** What gets compared: reps at a load become an estimated 1RM so different rep ranges line up. */
export const scoreOf = (r: BenchmarkResult) => (r.load_kg ? estimate1RM(r.load_kg, r.value, 0) : r.value);

export interface SeriesPoint { at: Date; value: number }

/** Results for one test and side. Hot-day results (high or extreme heat) are left out of trends. */
export function seriesFor(results: BenchmarkResult[], testId: string, side: Side | null): SeriesPoint[] {
  return results
    .filter((r) => r.test === testId && (r.side ?? null) === side && countsForTrend(r.heat))
    .map((r) => ({ at: new Date(r.created_at), value: scoreOf(r) }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

export type Trend = 'improving' | 'holding' | 'declining' | 'building';
export interface TrendResult { trend: Trend; from: number | null; to: number | null; pct: number | null; askContext: boolean; note: string }

/**
 * Rules K: compare the last two checks with his own history. First trend after 4 weeks of results,
 * then a longer 8 week view. Changes under the tolerance count as Holding.
 */
export function trendOf(series: SeriesPoint[], def: TestDef): TrendResult {
  const b = CONFIG.benchmarks;
  if (series.length < 2) return { trend: 'building', from: null, to: null, pct: null, askContext: false, note: 'Baseline set. A trend shows once you have a second result.' };
  const spanWeeks = (series[series.length - 1]!.at.getTime() - series[0]!.at.getTime()) / WEEK;
  if (spanWeeks < b.firstTrendWeeks) return { trend: 'building', from: series[0]!.value, to: series[series.length - 1]!.value, pct: null, askContext: false, note: `First trend after ${b.firstTrendWeeks} weeks of results.` };

  const last = series[series.length - 1]!;
  const inWindow = series.filter((p) => (last.at.getTime() - p.at.getTime()) / WEEK <= b.laterTrendWeeks);
  const pts = inWindow.length >= 2 ? inWindow : series.slice(-2);
  const recent = (pts.length >= 3 ? pts.slice(-2) : pts.slice(-1)).map((p) => p.value);
  const earlierPts = pts.length >= 3 ? pts.slice(0, -2) : pts.slice(0, 1);
  const earlier = earlierPts.reduce((a, p) => a + p.value, 0) / earlierPts.length;
  const now = recent.reduce((a, v) => a + v, 0) / recent.length;
  const raw = earlier === 0 ? 0 : (now - earlier) / Math.abs(earlier);
  const signed = def.higherBetter ? raw : -raw;
  const tol = Math.max(b.trendTolerancePct / 100, Math.abs(earlier) > 0 ? def.minChange / Math.abs(earlier) : 0);
  const trend: Trend = signed > tol ? 'improving' : signed < -tol ? 'declining' : 'holding';
  const askContext = trend === 'declining' && signed < -b.bigDropPct / 100;
  return { trend, from: earlier, to: now, pct: signed * 100, askContext, note: '' };
}

export interface AreaTrend { area: BenchmarkArea; trend: Trend; tests: { def: TestDef; side: Side | null; result: TrendResult }[] }

export function areaTrends(results: BenchmarkResult[]): AreaTrend[] {
  return AREAS.map((area) => {
    const tests: AreaTrend['tests'] = [];
    for (const def of TESTS.filter((t) => t.area === area)) {
      const sides: (Side | null)[] = def.perSide ? ['left', 'right'] : [null];
      for (const side of sides) {
        const s = seriesFor(results, def.id, side);
        if (s.length) tests.push({ def, side, result: trendOf(s, def) });
      }
    }
    const t = tests.map((x) => x.result.trend);
    const trend: Trend = t.includes('declining') ? 'declining' : t.includes('improving') ? 'improving' : t.includes('holding') ? 'holding' : 'building';
    return { area, trend, tests };
  });
}

/** Which check is due: a full one every 6 weeks, a quick one every 2 weeks, or a first baseline. */
export function checkDue(results: BenchmarkResult[], now: Date): 'baseline' | 'full' | 'quick' | null {
  if (!results.length) return 'baseline';
  const latest = (pred: (r: BenchmarkResult) => boolean) => results.filter(pred).reduce<Date | null>((m, r) => { const d = new Date(r.created_at); return !m || d > m ? d : m; }, null);
  const lastAny = latest(() => true)!;
  // A baseline of any kind starts the 6 week clock, so a quick baseline does not trigger an instant full check
  const lastFull = latest((r) => r.check === 'full' || r.check === undefined) ?? results.reduce<Date>((m, r) => { const d = new Date(r.created_at); return d < m ? d : m; }, new Date(results[0]!.created_at));
  if (!lastFull || (now.getTime() - lastFull.getTime()) / WEEK >= CONFIG.benchmarks.intervalWeeks) return 'full';
  if ((now.getTime() - lastAny.getTime()) / WEEK >= CONFIG.benchmarks.quickCheckIntervalWeeks) return 'quick';
  return null;
}

/**
 * Planner nudge (rules K): a Declining area gets priority until it holds. If nothing is declining,
 * favour the area with the most room, for a former athlete usually power, then speed and agility.
 */
export function areaPriorities(trends: AreaTrend[], stage: AnkleStage): Partial<Record<BenchmarkArea, number>> {
  const out: Partial<Record<BenchmarkArea, number>> = {};
  for (const t of trends) if (t.trend === 'declining') out[t.area] = 1;
  if (Object.keys(out).length) return out;
  if (stage >= CONFIG.benchmarks.minAnkleStage.speed_agility) out.speed_agility = 0.5;
  else if (stage >= CONFIG.benchmarks.minAnkleStage.power) out.power = 0.5;
  else out.balance_ankle = 0.5;
  return out;
}
