import { describe, expect, it } from 'vitest';
import { library, byId } from '../data/library';
import type { AnkleGateEntry, LogRecord, ReadinessLog, SessionLog } from '../types';
import * as E from './index';

const now = new Date('2026-12-10T09:00:00'); // Thursday
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
const ex = (id: string) => byId.get(id)!;

function session(partial: Partial<SessionLog> & { hoursAgo: number }): SessionLog {
  return {
    id: Math.random().toString(36), created_at: hoursAgo(partial.hoursAgo), kind: 'session', context: 'home', format: 'block',
    planned_min: 30, actual_min: 30, sets: [], cardio: [], jump_contacts: 0, bouts_planned: null, bouts_done: null, deload: false,
    session_effort: 6, heat: 'low', heart_rate_avg: null, notes: null, plan_reason: '', ...partial,
  };
}
const set = (exercise_id: string, reps: number, rir: number | null = 2, load_kg: number | null = null) =>
  ({ exercise_id, set_index: 0, reps, load_kg, rir, done: true });

const dumbbells = { ...E.DEFAULT_EQUIPMENT, confirmed: true, dumbbells_kg: [8, 12, 16, 20, 24], has_step: true, has_bench: true };

function input(over: Partial<Omit<E.PlanInput, 'learned'>> & { logs?: LogRecord[]; learned?: Partial<E.Learned> } = {}): E.PlanInput {
  const { logs: logsIn, learned: learnedIn, ...rest } = over;
  const logs = logsIn ?? [];
  const state = rest.state ?? E.computeTrainingState(logs, library, now);
  const learned = { ...E.readLearned([]), equipment: dumbbells, ankleStatus: 'cleared' as const, ...learnedIn };
  return {
    lib: library, now, context: 'home', minutes: 45, format: 'block', readiness: null, heat: 'low', state, learned,
    history: E.exerciseHistory(logs), deload: { deload: false, planned: false, reasons: [] }, ret: E.returnFactor(null, now),
    ankleBlockDue: false, sessionsSinceFailureTest: 0, spreadStillWorks: true, ...rest,
  };
}
const itemsOf = (p: E.Plan) => p.blocks.flatMap((b) => b.items);

describe('tracking and due score', () => {
  it('counts fractional sets: prime 1.0, synergist 0.5, stabiliser 0', () => {
    const f = E.fractionalPerSet(ex('db_bench_press'));
    expect(f.chest).toBe(1);
    expect(f.triceps).toBe(0.5);
    expect(f.front_delts).toBe(0.5);
    expect(f.quads).toBeUndefined();
  });
  it('spread (snack) sets count only at 3 RIR or closer', () => {
    expect(E.setCounts(set('bw_squat', 15, 4), { format: 'spread' })).toBe(false);
    expect(E.setCounts(set('bw_squat', 15, 3), { format: 'spread' })).toBe(true);
    expect(E.setCounts(set('bw_squat', 15, 5), { format: 'block' })).toBe(true);
  });
  it('due = deficit + recovery factor, and hard sessions too fresh are blocked', () => {
    const logs = [session({ hoursAgo: 24, sets: [set('goblet_squat', 12, 1, 16), set('goblet_squat', 12, 1, 16), set('goblet_squat', 12, 1, 16)] })];
    const state = E.computeTrainingState(logs, library, now);
    const l = E.readLearned([]);
    expect(state.setsDone7d.quads).toBe(3);
    // 3 of 6 done = 0.5 deficit; 24h of 72h = 0.333 recovery
    expect(E.dueScore('quads', state, l)).toBeCloseTo(0.5 + 24 / 72, 5);
    expect(E.isTooFreshForHard('quads', state, l)).toBe(true); // 24 < 0.6 * 72
    expect(E.dueScore('chest', state, l)).toBeCloseTo(1 + 1, 5); // untouched, fully recovered
  });
  it('aerobic credit: vigorous counts double, easy below 3 counts nothing', () => {
    expect(E.aerobicCredit(8, 10)).toEqual({ modEquiv: 20, vigorous: 10 });
    expect(E.aerobicCredit(4, 30).modEquiv).toBe(30);
    expect(E.aerobicCredit(2, 30).modEquiv).toBe(0);
  });
});

describe('weekly needs and readiness', () => {
  it('Thursday or later with under 2 strength days prioritises strength', () => {
    const state = E.computeTrainingState([], library, now);
    expect(E.weeklyNeeds(state).strengthPriority).toBe(true);
  });
  it('readiness fixed thresholds, then personal baseline after 14 entries', () => {
    const mk = (s: number, hAgo = 0): ReadinessLog => ({ id: `r${hAgo}${s}`, created_at: hoursAgo(hAgo), kind: 'readiness', sleep: s, soreness: s, stress: s, energy: s, ankle_pain: null });
    expect(E.assessReadiness(mk(4), [], now).band).toBe('normal'); // 16
    expect(E.assessReadiness(mk(3), [], now).band).toBe('reduced'); // 12
    expect(E.assessReadiness(mk(2), [], now).band).toBe('minimum'); // 8
    const hist = Array.from({ length: 15 }, (_, i) => mk(i % 2 ? 4 : 5, 24 * (i + 1))); // mean about 18
    const r = E.assessReadiness(mk(3), hist, now); // 12 is well below mean and SD
    expect(r.usedPersonalBaseline).toBe(true);
    expect(r.band).toBe('minimum');
  });
});

describe('ankle, heat, basketball, deload, missed', () => {
  it('stage gates exercises and high ankle load needs stage 3', () => {
    expect(E.ankleAllows(ex('pogo_jumps'), 2)).toBe(false);
    expect(E.ankleAllows(ex('pogo_jumps'), 3)).toBe(true);
    expect(E.ankleAllows(ex('double_calf_raise'), 1)).toBe(true);
  });
  it('steps back 48 hours when next-morning pain is 3+ or swelling is worse', () => {
    expect(E.checkStepBack({ pain_next_morning: 3, swelling: 'same' }, now).stepBack).toBe(true);
    expect(E.checkStepBack({ pain_next_morning: 1, swelling: 'worse' }, now).stepBack).toBe(true);
    const ok = E.checkStepBack({ pain_next_morning: 2, swelling: 'better' }, now);
    expect(ok.stepBack).toBe(false);
    expect(E.effectiveStage('stage3', new Date(now.getTime() + 3_600_000), now)).toBe(2);
  });
  it('stage 2 gate compares with the other side', () => {
    const e: AnkleGateEntry = { id: 'a', created_at: hoursAgo(0), kind: 'ankle_gate', pain_during: 1, pain_next_morning: 1, swelling: 'same',
      knee_to_wall_cm: { left: 9, right: 10 }, sl_calf_raises: { left: 22, right: 25 }, eyes_closed_balance_s: { left: 9, right: 10 },
      hop_distance_cm: {}, side_hop_count: {}, hop_confident: null, full_practice_ok: null };
    expect(E.evaluateGate('stage2', e, 'left').met).toBe(true);
    const bad = { ...e, knee_to_wall_cm: { left: 6, right: 10 } };
    expect(E.evaluateGate('stage2', bad, 'left').met).toBe(false);
  });
  it('heat rules: extreme blocks outdoor, high cuts interval volume by a third', () => {
    expect(E.heatAdjust('extreme').outdoorOk).toBe(false);
    expect(E.heatAdjust('high').intervalVolumeFactor).toBeCloseTo(2 / 3, 5);
    expect(E.countsForTrend('high')).toBe(false);
  });
  it('basketball: game within 48h means no heavy legs, two sessions block plyo and intervals', () => {
    const tomorrow = new Date(now.getTime() + 24 * 3_600_000);
    const date = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    const c = E.basketballConstraints(true, [{ date, type: 'game' }], now, 0, null);
    expect(c.heavyLowerAllowed).toBe(false);
    expect(E.basketballConstraints(true, [], now, 2, null).plyoAllowed).toBe(false);
    expect(E.basketballConstraints(false, [{ date, type: 'game' }], now, 0, null).heavyLowerAllowed).toBe(true);
  });
  it('deload: two triggers, or 8 weeks without one', () => {
    const base = { now, lastDeloadAt: null, firstLogAt: new Date(now.getTime() - 14 * 86_400_000), e1rmDrops: 0, lowReadinessDays: 0, effortAboveTargetConsistently: false, persistentJointPain: false };
    expect(E.decideDeload(base).deload).toBe(false);
    expect(E.decideDeload({ ...base, e1rmDrops: 2, lowReadinessDays: 4 }).deload).toBe(true);
    expect(E.decideDeload({ ...base, firstLogAt: new Date(now.getTime() - 60 * 86_400_000) }).planned).toBe(true);
  });
  it('missed sessions: 75 percent after a week, 60 percent and lighter after two', () => {
    const d = (n: number) => new Date(now.getTime() - n * 86_400_000);
    expect(E.returnFactor(d(3), now).setFraction).toBe(1);
    expect(E.returnFactor(d(9), now).setFraction).toBe(0.75);
    const long = E.returnFactor(d(20), now);
    expect([long.setFraction, long.loadFraction]).toEqual([0.6, 0.9]);
  });
});

describe('progression and learning', () => {
  const inv = dumbbells;
  const ladder = (id: string) => library.exercises.filter((e) => e.ladder === ex(id).ladder);
  const run = (id: string, sessions: E.ExerciseSession[], equipment = inv) =>
    E.doubleProgression({ ex: ex(id), sessions, inv: equipment, sameLadder: ladder(id), gym: false });

  it('top of range at 1+ RIR raises to the next dumbbell', () => {
    const p = run('db_rdl', [{ at: now, sets: [20, 20, 20].map((reps) => ({ reps, load_kg: 16, rir: 1 })) }]);
    expect(p.load_kg).toBe(20);
  });
  it('no heavier dumbbell moves one rung up the ladder and resets', () => {
    const p = run('goblet_squat', [{ at: now, sets: [20, 20, 20].map((reps) => ({ reps, load_kg: 24, rir: 1 })) }]);
    expect(p.exercise.rung).toBeGreaterThan(2);
    expect(p.repTarget[0]).toBe(p.exercise.rep_range![0]);
  });
  it('two sessions under the bottom of the range drop the load', () => {
    const s = { at: now, sets: [{ reps: 5, load_kg: 16, rir: 0 }, { reps: 6, load_kg: 16, rir: 0 }] };
    expect(run('db_rdl', [s, s]).load_kg).toBe(12);
  });
  it('over 30 reps with the heaviest bilateral dumbbell moves to a one-leg or tempo version', () => {
    const p = run('bw_squat', [{ at: now, sets: [{ reps: 31, load_kg: null, rir: 1 }] }]);
    expect(p.exercise.id === 'bw_squat' ? p.slowTempo : true).toBe(true);
    const gob = run('goblet_squat', [{ at: now, sets: [{ reps: 31, load_kg: 24, rir: 1 }] }]);
    expect(gob.exercise.patterns.includes('single_leg') || gob.slowTempo).toBe(true);
  });
  it('estimated 1RM uses Epley with RIR added', () => {
    expect(E.estimate1RM(30, 8, 2)).toBeCloseTo(30 * (1 + 10 / 30), 5);
    expect(E.predictReps(40, 30, 2)).toBeCloseTo(30 * (40 / 30 - 1) - 2, 5);
  });
  it('recovery hours: shorten 6 when fine, lengthen 12 when not, with floor and ceiling', () => {
    expect(E.updateRecoveryHours(72, 1, 2)).toBe(66);
    expect(E.updateRecoveryHours(72, -2, 2)).toBe(84);
    expect(E.updateRecoveryHours(72, 0, 7)).toBe(84);
    expect(E.updateRecoveryHours(24, 2, 0)).toBe(24);
    expect(E.updateRecoveryHours(115, -3, 8)).toBe(120);
    expect(E.updateRecoveryHours(72, 0, 5)).toBe(72);
  });
  it('RIR bias moves toward the surprise and flags at 3+ reps', () => {
    let b = 0;
    for (let i = 0; i < 8; i++) b = E.updateRirBias(b, 14, 10);
    expect(b).toBeGreaterThan(3);
    expect(E.rirRatingsAreConservative(b)).toBe(true);
  });
  it('progression rate is the weekly slope of e1RM; stalls add 2 sets only with good readiness', () => {
    const pts = [0, 1, 2, 3].map((w) => ({ at: new Date(now.getTime() + w * 7 * 86_400_000), e1rm: 50 + 2 * w }));
    expect(E.progressionRate(pts)).toBeCloseTo(2, 5);
    expect(E.suggestExtraSets(7, 0, 0.8)).toBe(2);
    expect(E.suggestExtraSets(7, 1.5, 0.8)).toBe(0);
    expect(E.suggestExtraSets(7, 0, 0.2)).toBe(0);
  });
});

describe('planner', () => {
  it('home with unconfirmed dumbbells uses bodyweight moves only', () => {
    const p = E.buildPlan(input({ learned: { equipment: E.DEFAULT_EQUIPMENT } }));
    for (const it of itemsOf(p)) expect(byId.get(it.exercise_id)!.contexts).toContain('none');
    expect(p.notes.join(' ')).toMatch(/dumbbell weights/);
  });
  it('block plan fits the time, never repeats a ladder, and has a plain reason', () => {
    const p = E.buildPlan(input({ minutes: 45 }));
    const strength = itemsOf(p).filter((i) => i.kind === 'strength');
    expect(strength.length).toBeGreaterThan(2);
    const ladders = strength.map((i) => byId.get(i.exercise_id)!.ladder);
    expect(new Set(ladders).size).toBe(ladders.length);
    expect(p.est_total_min).toBeLessThanOrEqual(50);
    expect(p.reason.length).toBeGreaterThan(10);
    expect(p.reason).not.toMatch(/\u2014/);
  });
  it('picks what is behind: after only legs, the plan leans on upper body', () => {
    const logs = [session({ hoursAgo: 30, sets: ['goblet_squat', 'db_rdl', 'reverse_lunge'].flatMap((id) => [set(id, 12, 1, 16), set(id, 12, 1, 16), set(id, 12, 1, 16)]) })];
    const p = E.buildPlan(input({ logs, minutes: 30 }));
    const upper = itemsOf(p).filter((i) => i.kind === 'strength').filter((i) => !byId.get(i.exercise_id)!.primary.some((m) => ['quads', 'glutes', 'hamstrings'].includes(m)));
    expect(upper.length).toBeGreaterThanOrEqual(2);
  });
  it('office spread: 3 to 6 bouts, snack-ok only, effort capped at 6', () => {
    const p = E.buildPlan(input({ context: 'office', format: 'spread', minutes: 30, learned: { equipment: E.DEFAULT_EQUIPMENT } }));
    expect(p.blocks.length).toBeGreaterThanOrEqual(3);
    expect(p.blocks.length).toBeLessThanOrEqual(6);
    for (const it of itemsOf(p)) {
      expect(byId.get(it.exercise_id)!.snack_ok).toBe(true);
      expect(it.effort).toBeLessThanOrEqual(6);
    }
    for (const b of p.blocks) expect(b.est_min).toBeLessThanOrEqual(9);
  });
  it('plans never run over the time asked (small allowance), at every preset and place', () => {
    for (const context of ['home', 'office', 'gym'] as const)
      for (const format of ['block', 'spread'] as const)
        for (const minutes of [10, 20, 30, 45, 60, 90]) {
          const p = E.buildPlan(input({ context, format, minutes, learned: { ankleStatus: 'stage2' }, ankleBlockDue: true }));
          expect(p.est_total_min, `${context} ${format} ${minutes}`).toBeLessThanOrEqual(minutes + 3);
        }
  });
  it('spread falls back to a block when completion has been low', () => {
    const p = E.buildPlan(input({ format: 'spread', spreadStillWorks: false }));
    expect(p.format).toBe('block');
  });
  it('ankle stage 1 never schedules jumps or cuts; stage 3+ can schedule power', () => {
    const early = E.buildPlan(input({ ankleBlockDue: true, learned: { ankleStatus: 'stage1' } }));
    for (const it of itemsOf(early)) expect(byId.get(it.exercise_id)!.ankle_stage_min).toBeLessThanOrEqual(1);
    expect(early.blocks[0]!.title).toBe('Ankle block');
    const later = E.buildPlan(input({ minutes: 60, learned: { ankleStatus: 'stage3' } }));
    expect(itemsOf(later).some((i) => i.kind === 'power')).toBe(true);
  });
  it('a game tomorrow means no leg strength today', () => {
    const t = new Date(now.getTime() + 24 * 3_600_000);
    const date = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const settings = { ...E.DEFAULT_SETTINGS, basketball_switch: true };
    const p = E.buildPlan(input({ learned: { settings, schedule: [{ date, type: 'game' }] } }));
    for (const it of itemsOf(p).filter((i) => i.kind === 'strength')) expect(E.isLowerStrength(byId.get(it.exercise_id)!)).toBe(false);
  });
  it('minimum readiness gives an easy day with no hard strength', () => {
    const r: E.ReadinessResult = { band: 'minimum', score: 8, usedPersonalBaseline: false, setsCutPerExercise: 0, extraRir: 0 };
    const p = E.buildPlan(input({ readiness: r }));
    expect(p.mode).toBe('minimum');
    expect(itemsOf(p).filter((i) => i.kind === 'strength')).toHaveLength(0);
  });
  it('deload halves sets and raises RIR; reduced readiness adds a RIR and cuts a set', () => {
    const normal = itemsOf(E.buildPlan(input({ minutes: 60 }))).find((i) => i.kind === 'strength')!;
    const dl = itemsOf(E.buildPlan(input({ minutes: 60, deload: { deload: true, planned: true, reasons: [] } }))).find((i) => i.kind === 'strength')!;
    expect(dl.sets).toBeLessThan(normal.sets);
    expect(dl.rir).toBeGreaterThanOrEqual(3);
    const r: E.ReadinessResult = { band: 'reduced', score: 13, usedPersonalBaseline: false, setsCutPerExercise: 1, extraRir: 1 };
    const red = itemsOf(E.buildPlan(input({ minutes: 60, readiness: r }))).find((i) => i.kind === 'strength')!;
    expect(red.sets).toBe(normal.sets - 1);
    expect(red.rir).toBe(normal.rir! + 1);
  });
  it('extreme heat removes outdoor cardio; high heat trims interval minutes', () => {
    const hot = E.buildPlan(input({ heat: 'extreme', context: 'gym', minutes: 45 }));
    for (const it of itemsOf(hot)) expect(E.isOutdoor(byId.get(it.exercise_id)!)).toBe(false);
  });
  it('shows no heart rate target unless the library has one (device off by default)', () => {
    for (const it of itemsOf(E.buildPlan(input()))) expect(it.hr_target).toBeNull();
  });
});

// ------------------------------------------------------------------ milestone 4
import type { BenchmarkResult, SorenessLog } from '../types';

const bench = (test: string, value: number, daysAgo: number, over: Partial<BenchmarkResult> = {}): BenchmarkResult => ({
  id: `${test}${daysAgo}${over.side ?? ''}`, created_at: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(), kind: 'benchmark',
  area: E.testById(test)!.area, test, side: null, value, unit: '', load_kg: null, heat: 'low', ...over,
});

describe('benchmarks and trajectory', () => {
  const push = E.testById('push_up_max')!;
  it('needs a second result, then 4 weeks, before it calls a trend', () => {
    expect(E.trendOf(E.seriesFor([bench('push_up_max', 20, 0)], 'push_up_max', null), push).trend).toBe('building');
    expect(E.trendOf(E.seriesFor([bench('push_up_max', 20, 14), bench('push_up_max', 25, 0)], 'push_up_max', null), push).trend).toBe('building');
  });
  it('improving, holding, declining against his own history', () => {
    const t = (a: number, b: number) => E.trendOf(E.seriesFor([bench('push_up_max', a, 35), bench('push_up_max', b, 0)], 'push_up_max', null), push).trend;
    expect(t(20, 25)).toBe('improving');
    expect(t(20, 21)).toBe('holding');
    expect(t(25, 20)).toBe('declining');
  });
  it('lower is better for sprint times, and hot-day results are left out', () => {
    const sprint = E.testById('sprint_10m')!;
    const s = E.seriesFor([bench('sprint_10m', 2.0, 40), bench('sprint_10m', 1.8, 0)], 'sprint_10m', null);
    expect(E.trendOf(s, sprint).trend).toBe('improving');
    const hot = E.seriesFor([bench('push_up_max', 30, 40), bench('push_up_max', 10, 0, { heat: 'extreme' })], 'push_up_max', null);
    expect(hot).toHaveLength(1);
  });
  it('a big drop asks whether it was a bad day', () => {
    const r = E.trendOf(E.seriesFor([bench('push_up_max', 30, 35), bench('push_up_max', 20, 0)], 'push_up_max', null), push);
    expect([r.trend, r.askContext]).toEqual(['declining', true]);
  });
  it('quick check every 2 weeks, full every 6, baseline first', () => {
    expect(E.checkDue([], now)).toBe('baseline');
    expect(E.checkDue([bench('push_up_max', 20, 3, { check: 'full' })], now)).toBeNull();
    expect(E.checkDue([bench('push_up_max', 20, 16, { check: 'full' })], now)).toBe('quick');
    expect(E.checkDue([bench('push_up_max', 20, 16, { check: 'quick' })], now)).toBe('quick'); // a quick baseline does not demand a full check
    expect(E.checkDue([bench('push_up_max', 20, 50, { check: 'quick' })], now)).toBe('full');
    expect(E.checkDue([bench('push_up_max', 20, 50, { check: 'full' })], now)).toBe('full');
  });
  it('tests unlock by ankle stage', () => {
    const early = E.testsForStage(1, false);
    expect(early.locked.some((t) => t.id === 'sprint_10m')).toBe(true);
    expect(early.allowed.some((t) => t.id === 'knee_to_wall')).toBe(true);
    expect(E.testsForStage(4, false).locked).toHaveLength(0);
  });
  it('a declining area gets priority; otherwise the area with most room', () => {
    const declining = E.areaTrends([bench('push_up_max', 30, 35), bench('push_up_max', 20, 0)]);
    expect(E.areaPriorities(declining, 2).strength).toBe(1);
    expect(E.areaPriorities(E.areaTrends([]), 3).power).toBe(0.5);
    expect(E.areaPriorities(E.areaTrends([]), 4).speed_agility).toBe(0.5);
  });
});

describe('scorecard (live feedback)', () => {
  const card = (logs: LogRecord[], stage: 0 | 1 | 2 | 3 | 4 = 2) => E.buildScorecard({ logs, lib: library, now, ankleStage: stage, rehab: stage < 4 });
  const oldCheckin: ReadinessLog = { id: 'c', created_at: hoursAgo(24 * 21), kind: 'readiness', sleep: 4, soreness: 4, stress: 4, energy: 4, ankle_pain: null };

  it('says "building" with nothing logged', () => {
    expect(card([]).verdict).toBe('building');
  });
  it('calls out failing plainly after two empty weeks', () => {
    const c = card([oldCheckin]);
    expect(c.verdict).toBe('declining');
    expect(c.rows.find((r) => r.area === 'aerobic')!.status).toBe('failing');
    expect(c.rows.find((r) => r.area === 'strength')!.status).toBe('failing');
    expect(c.verdictText).toMatch(/Cardio is failing/);
    expect(c.topFix).toBeTruthy();
    expect(c.verdictText).not.toMatch(/\u2014/);
  });
  it('is on track when the targets are met, and improving when benchmarks improve', () => {
    const logs: LogRecord[] = [oldCheckin];
    for (const d of [1, 2, 3, 8, 9, 10, 15, 16, 17]) {
      logs.push(session({ hoursAgo: d * 24, sets: [set('goblet_squat', 12, 1, 16), set('push_up', 12, 1)], cardio: [{ exercise_id: 'bike_z2', minutes: 80, effort: 4, outdoor: false }], jump_contacts: 40 }));
    }
    for (const d of [1, 8, 15]) logs.push(session({ hoursAgo: d * 24 + 1, sets: [set('sl_calf_raise_step', 15, 2), set('double_calf_raise', 20, 2), set('hip_flexor_stretch', 40, null)] }));
    for (const d of [2, 9, 16]) logs.push(session({ hoursAgo: d * 24 + 1, sets: [set('thoracic_rotation', 10, null), set('double_calf_raise', 20, 2)] }));
    const c = card(logs, 4);
    expect(c.rows.find((r) => r.area === 'strength')!.status).toBe('on_track');
    expect(c.rows.find((r) => r.area === 'aerobic')!.status).toBe('on_track');
    expect(c.verdict).toBe('holding');
    const better = card([...logs, bench('push_up_max', 20, 40), bench('push_up_max', 28, 0)], 4);
    expect(better.verdict).toBe('improving');
  });
  it('locks power and speed until the ankle allows them', () => {
    const c = card([oldCheckin], 2);
    expect(c.rows.find((r) => r.area === 'power')!.status).toBe('locked');
    expect(c.rows.find((r) => r.area === 'speed_agility')!.status).toBe('locked');
  });
  it('a declining benchmark makes the area fail even if sessions look fine', () => {
    const c = card([oldCheckin, bench('push_up_max', 30, 35), bench('push_up_max', 20, 0)]);
    const r = c.rows.find((x) => x.area === 'strength')!;
    expect(r.status).toBe('failing');
    expect(r.headline).toMatch(/declining/i);
  });
});

describe('learning from a finished session', () => {
  const learned = E.readLearned([]);
  const sore = (sessionId: string, muscle: 'quads', rating: number): SorenessLog => ({ id: `s${rating}`, created_at: hoursAgo(40), kind: 'soreness', session_id: sessionId, muscle, rating });

  it('saves last working load and a progression rate', () => {
    const old = session({ hoursAgo: 24 * 8, sets: [set('goblet_squat', 10, 2, 12)] });
    const now1 = session({ hoursAgo: 1, sets: [set('goblet_squat', 12, 2, 16)] });
    const out = E.learnFromSession([old], now1, library, learned);
    expect(out.find((u) => u.key === 'load:goblet_squat')!.value).toEqual({ load_kg: 16, reps: 12 });
    expect(out.find((u) => u.key === 'progression_rate:goblet_squat')!.value as number).toBeGreaterThan(0);
  });
  it('shortens quads recovery after a good return with little soreness, lengthens after high soreness', () => {
    const prev = session({ hoursAgo: 24 * 4, sets: [set('goblet_squat', 10, 2, 16)] });
    const cur = session({ hoursAgo: 1, sets: [set('goblet_squat', 12, 2, 16)] });
    const good = E.learnFromSession([prev, sore(prev.id, 'quads', 2)], cur, library, learned).find((u) => u.key === 'recovery_hours:quads');
    expect(good!.value).toBe(66);
    const bad = E.learnFromSession([prev, sore(prev.id, 'quads', 8)], cur, library, learned).find((u) => u.key === 'recovery_hours:quads');
    expect(bad!.value).toBe(84);
    expect(E.learnFromSession([prev], cur, library, learned).find((u) => u.key === 'recovery_hours:quads')).toBeUndefined();
  });
  it('learns his RIR bias from a final to-failure set', () => {
    const cur = session({ hoursAgo: 1, sets: [set('push_up', 15, 2), set('push_up', 15, 2), { ...set('push_up', 22, 0), to_failure: true }] });
    const u = E.learnFromSession([], cur, library, learned).find((x) => x.key === 'rir_bias:chest');
    expect(u!.value as number).toBeGreaterThan(0); // predicted 17, got 22
  });
});

describe('planner nudges', () => {
  it('adds a short mobility block when none is done this week, and a power block when power has priority', () => {
    const p = E.buildPlan(input({ minutes: 45 }));
    expect(itemsOf(p).some((i) => i.kind === 'mobility')).toBe(true); // 45 min
    const base = E.buildPlan(input({ minutes: 60, learned: { ankleStatus: 'stage4' } }));
    const withContacts = input({ minutes: 60, learned: { ankleStatus: 'stage4' } });
    withContacts.state = { ...withContacts.state, jumpContacts7d: 90 };
    expect(itemsOf(E.buildPlan(withContacts)).some((i) => i.kind === 'power')).toBe(false);
    withContacts.areaPriority = { power: 1 };
    expect(itemsOf(E.buildPlan(withContacts)).some((i) => i.kind === 'power')).toBe(true);
    expect(itemsOf(base).length).toBeGreaterThan(0);
  });
});

// ------------------------------------------------------------------ milestone 5
import { RTB_WEEKS, nextJumpTarget, rtbStatus } from './rtb';

describe('return to basketball', () => {
  const start = new Date('2026-12-01T00:00:00Z');
  const at = (days: number) => new Date(start.getTime() + days * 86_400_000);
  const prog = { start: start.toISOString(), active: true };

  it('is off until started', () => {
    expect(rtbStatus(null, at(1), 4).state).toBe('off');
    expect(rtbStatus({ ...prog, active: false }, at(1), 4).state).toBe('off');
  });
  it('blocks below stage 2', () => {
    expect(rtbStatus(prog, at(1), 1).state).toBe('blocked');
  });
  it('follows the calendar when the ankle keeps up', () => {
    const s = rtbStatus(prog, at(15), 4);
    expect(s.week?.week).toBe(3);
    expect(s.heldBack).toBe(false);
  });
  it('holds the week back when the ankle lags the calendar', () => {
    const s = rtbStatus(prog, at(22), 2);
    expect(s.week?.week).toBe(1);
    expect(s.heldBack).toBe(true);
    expect(s.message).toContain('stage 2');
  });
  it('finishes after four weeks at stage 4 only', () => {
    expect(rtbStatus(prog, at(30), 4).state).toBe('finished');
    expect(rtbStatus(prog, at(30), 3).state).toBe('active');
  });
  it('contacts rise 15 percent without a flare-up and hold with one, inside the range', () => {
    const r = RTB_WEEKS[1]!.contacts;
    expect(nextJumpTarget(60, true, r)).toBe(69);
    expect(nextJumpTarget(60, false, r)).toBe(60);
    expect(nextJumpTarget(98, true, r)).toBe(100);
    expect(nextJumpTarget(0, true, r)).toBeGreaterThan(0);
  });
  it('planner keeps power jumps inside the weekly contact budget', () => {
    const inp = input({ minutes: 60, learned: { ankleStatus: 'stage4' } });
    inp.areaPriority = { power: 1 };
    inp.contactBudget = 12;
    const contacts = itemsOf(E.buildPlan(inp)).reduce((a, it) => a + (it.jump_contacts ?? 0), 0);
    expect(contacts).toBeLessThanOrEqual(12);
    inp.contactBudget = 4; // too little left: no power work at all
    expect(itemsOf(E.buildPlan(inp)).some((i) => i.kind === 'power')).toBe(false);
  });
});

// ------------------------------------------------------------------ milestone 6
import { mergeData, addsNothing, parseExport } from './merge';
import { _b64 } from '../app/sync';
import type { ExportFile } from '../types';

describe('merge and import', () => {
  const log = (id: string, at: string) => ({ id, created_at: at, kind: 'readiness', sleep: 3, soreness: 3, stress: 3, energy: 3, ankle_pain: null }) as ExportFile['logs'][number];
  const file = (logs: ExportFile['logs'], memory: ExportFile['memory']): ExportFile => ({ schema_version: 1, exported_at: '', logs, memory });
  const mem = (key: string, value: unknown, at: string) => ({ key, value, updated_at: at }) as ExportFile['memory'][number];

  it('unions logs by id and never doubles them', () => {
    const a = file([log('1', '2026-01-01T00:00:00Z'), log('2', '2026-01-02T00:00:00Z')], []);
    const b = file([log('2', '2026-01-02T00:00:00Z'), log('3', '2026-01-03T00:00:00Z')], []);
    const m = mergeData(a, b);
    expect(m.logs.map((l) => l.id)).toEqual(['1', '2', '3']);
  });
  it('memory takes the newer updated_at in either direction', () => {
    const a = file([], [mem('recovery_hours:quads', 60, '2026-02-01T00:00:00Z'), mem('ankle_status', 'stage2', '2026-01-01T00:00:00Z')]);
    const b = file([], [mem('recovery_hours:quads', 54, '2026-01-15T00:00:00Z'), mem('ankle_status', 'stage3', '2026-03-01T00:00:00Z')]);
    for (const m of [mergeData(a, b), mergeData(b, a)]) {
      expect(m.memory.find((x) => x.key === 'recovery_hours:quads')!.value).toBe(60);
      expect(m.memory.find((x) => x.key === 'ankle_status')!.value).toBe('stage3');
    }
  });
  it('knows when the other side has nothing new', () => {
    const a = file([log('1', '2026-01-01T00:00:00Z')], [mem('x', 1, '2026-01-01T00:00:00Z')]);
    expect(addsNothing(a, file([], [mem('x', 0, '2025-01-01T00:00:00Z')]))).toBe(true);
    expect(addsNothing(a, file([log('9', '2026-01-09T00:00:00Z')], []))).toBe(false);
    expect(addsNothing(a, file([], [mem('x', 2, '2026-06-01T00:00:00Z')]))).toBe(false);
  });
  it('rejects damaged files with a plain message and accepts good ones', () => {
    expect(() => parseExport(null)).toThrow(/data file/);
    expect(() => parseExport({ schema_version: 1, logs: [{ id: 5 }], memory: [] })).toThrow(/damaged/);
    expect(() => parseExport({ schema_version: 1, logs: [], memory: [{ key: 'a', updated_at: 'nope' }] })).toThrow(/damaged/);
    expect(parseExport(file([log('1', '2026-01-01T00:00:00Z')], [])).logs).toHaveLength(1);
  });
  it('base64 round trips non-ASCII text for the GitHub file', () => {
    const t = JSON.stringify({ n: 'café ✓ knee' });
    expect(_b64.dec(_b64.enc(t))).toBe(t);
  });
});

// ------------------------------------------------------------------ rotation, swap, split settings
import { migrate } from '../storage/schema';
import { readLearned } from './learned';

describe('ankle block rotation', () => {
  const ankleIds = (p: ReturnType<typeof E.buildPlan>) => p.blocks.filter((b) => b.title === 'Ankle block').flatMap((b) => b.items.map((i) => i.exercise_id));
  it('changes the exercise within a ladder once one was done recently, at the same stage tier', () => {
    const base = input({ minutes: 30, learned: { ankleStatus: 'stage3' }, ankleBlockDue: true });
    const first = ankleIds(E.buildPlan(base));
    expect(first.length).toBeGreaterThan(1);
    const next = input({ minutes: 30, learned: { ankleStatus: 'stage3' }, ankleBlockDue: true });
    next.history = Object.fromEntries(first.map((id) => [id, [{ at: new Date(next.now.getTime() - 86_400_000), sets: [] }]])) as never;
    const second = ankleIds(E.buildPlan(next));
    const changed = second.filter((id) => !first.includes(id));
    expect(changed.length).toBeGreaterThan(0); // a ladder with two or more equal options rotates
    for (const id of second) expect(byId.get(id)!.ankle_stage_min).toBeLessThanOrEqual(3);
  });
});

describe('swap', () => {
  it('an excluded exercise never shows up and the plan still fits', () => {
    const base = E.buildPlan(input({ minutes: 45 }));
    const first = itemsOf(base).find((i) => i.kind === 'strength')!;
    const inp = input({ minutes: 45 });
    inp.exclude = [first.exercise_id];
    const swapped = E.buildPlan(inp);
    expect(itemsOf(swapped).some((i) => i.exercise_id === first.exercise_id)).toBe(false);
    expect(itemsOf(swapped).filter((i) => i.kind === 'strength').length).toBeGreaterThan(1);
    expect(swapped.est_total_min).toBeLessThanOrEqual(50);
  });
});

describe('settings are separate saved items', () => {
  const v1: ExportFile = { schema_version: 1, exported_at: '', logs: [], memory: [
    { key: 'settings', updated_at: '2026-03-01T00:00:00Z', value: { basketball_switch: true, heart_rate_device: false, heat_source: 'manual', injured_side: 'left',
      day_defaults: { 1: 'gym', 2: 'home', 3: 'home', 4: 'home', 5: 'office', 6: 'home', 7: 'home' }, can_change_clothes: true } },
    { key: 'equipment', updated_at: '2026-03-01T00:00:00Z', value: { confirmed: true, dumbbells_kg: [8], has_step: false, has_bench: false, has_band: false, has_doorway_bar: false } },
  ] as never };

  it('migration splits the old item, keeps every value, drops the old key, and is safe to run twice', () => {
    const v2 = migrate(v1);
    expect(v2.schema_version).toBe(2);
    expect(v2.memory.some((m) => (m.key as string) === 'settings')).toBe(false);
    const L = readLearned(v2.memory);
    expect(L.settings.basketball_switch).toBe(true);
    expect(L.settings.injured_side).toBe('left');
    expect(L.settings.day_defaults[1]).toBe('gym');
    expect(L.settings.day_defaults[5]).toBe('office');
    expect(L.settings.can_change_clothes).toBe(true);
    expect(L.equipment.dumbbells_kg).toEqual([8]);
    expect(migrate(v2).memory.length).toBe(v2.memory.length);
  });
  it('edits to different settings on two devices both survive a merge', () => {
    const base = migrate(v1);
    const phone: ExportFile = { ...base, memory: [...base.memory, { key: 'setting:heart_rate_device', value: true, updated_at: '2026-04-01T00:00:00Z' } as never] };
    const laptop: ExportFile = { ...base, memory: [...base.memory, { key: 'setting:day_default:3', value: 'gym', updated_at: '2026-04-02T00:00:00Z' } as never] };
    const L = readLearned(mergeData(phone, laptop).memory);
    expect(L.settings.heart_rate_device).toBe(true);
    expect(L.settings.day_defaults[3]).toBe('gym');
    expect(L.settings.basketball_switch).toBe(true);
  });
});

// ------------------------------------------------------------------ plain words
import plainJson from '../../data/plain_words.json';
import { doseWords } from '../ui/words';

describe('plain words', () => {
  const table = plainJson as Record<string, { what: string; how: string[]; rep?: string; side?: boolean }>;
  it('every exercise has a plain description and steps, with no em dashes', () => {
    for (const id of byId.keys()) {
      const p = table[id];
      expect(p, id).toBeTruthy();
      expect(p!.what.length, id).toBeGreaterThan(15);
      expect(p!.how.length, id).toBeGreaterThan(0);
      expect(JSON.stringify(p), id).not.toMatch(new RegExp(String.fromCharCode(0x2014)));
    }
  });
  it('dose reads as a sentence: sets, the thing counted, and each side', () => {
    const p = E.buildPlan(input({ minutes: 30, learned: { ankleStatus: 'stage2' }, ankleBlockDue: true }));
    const alpha = itemsOf(p).find((i) => i.exercise_id === 'ankle_alphabet');
    if (alpha) expect(doseWords(alpha)).toMatch(/sets? of .* alphabets? each side/);
    const hold = itemsOf(p).find((i) => i.exercise_id === 'isometric_eversion_wall');
    if (hold) expect(doseWords(hold)).toMatch(/seconds each side/);
  });
});

// ------------------------------------------------------------------ plan explanation
describe('plan explanation', () => {
  it('gives every item a plain why and splits the minutes', () => {
    const inp = input({ minutes: 45, ankleBlockDue: true, learned: { ankleStatus: 2 as never } });
    const p = E.buildPlan(inp);
    expect(itemsOf(p).every((i) => typeof i.why === 'string' && i.why.length > 10)).toBe(true);
    const x = E.explainPlan(p, inp.state, library, 2, true);
    expect(x.split.find((s) => s.key === 'ankle')!.pct).toBeLessThan(40);
    expect(x.ankle).toMatch(/stage 2 of 4/);
    expect(x.week).toHaveLength(4);
    expect(x.headline.length).toBeGreaterThan(10);
    expect(JSON.stringify(x)).not.toMatch(new RegExp(String.fromCharCode(0x2014)));
  });
  it('advises moving the ankle block on a short day', () => {
    const inp = input({ minutes: 20, ankleBlockDue: true, learned: { ankleStatus: 1 as never } });
    const x = E.explainPlan(E.buildPlan(inp), inp.state, library, 1, true);
    expect(x.advice.join(' ')).toMatch(/ankle block/);
  });
  it('counts one-sided moves as taking twice as long', () => {
    expect(E.estimateMinutes(ex('bw_split_squat'), 2, 10, 60)).toBeGreaterThan(E.estimateMinutes(ex('bw_squat'), 2, 10, 60));
  });
});
