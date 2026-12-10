import { CONFIG } from '../config';
import type { BenchmarkArea, BenchmarkResult, ExerciseLibrary, LogRecord, SessionLog, AnkleStage } from '../types';
import { AREA_LABEL, AREAS, areaTrends, type AreaTrend, type Trend } from './benchmarks';
import { aerobicCredit, gameCredit, isHardSet } from './tracking';
import { DAY, startOfWeek, weekday } from './util';

const WEEK = 7 * DAY;
export type AreaStatus = 'on_track' | 'behind' | 'failing' | 'building' | 'locked';

export interface WeekSummary {
  start: Date;
  modEquiv: number; vigorous: number; strengthDays: number; jumpContacts: number;
  ankleBlocks: number; mobility: number; sessions: number;
}

export interface AreaRow {
  area: BenchmarkArea;
  label: string;
  status: AreaStatus;
  headline: string; // plain words, blunt when it needs to be
  fix: string | null; // one concrete thing to do
  details: string[]; // numbers live here
  trend: Trend;
}

export interface Scorecard {
  verdict: 'improving' | 'holding' | 'declining' | 'building';
  verdictText: string;
  topFix: string | null;
  rows: AreaRow[];
  thisWeek: WeekSummary;
  lastWeek: WeekSummary;
  weekBefore: WeekSummary;
}

const REHAB_LADDERS = new Set(['ankle_mob', 'eversion', 'calf', 'balance', 'hop']);

export function summariseWeek(logs: LogRecord[], lib: ExerciseLibrary, start: Date): WeekSummary {
  const end = new Date(start.getTime() + WEEK);
  const types = new Map(lib.exercises.map((e) => [e.id, e]));
  const w: WeekSummary = { start, modEquiv: 0, vigorous: 0, strengthDays: 0, jumpContacts: 0, ankleBlocks: 0, mobility: 0, sessions: 0 };
  const days = new Set<string>();
  for (const l of logs) {
    if (l.kind === 'game') {
      const d = new Date(`${l.date}T12:00:00`);
      if (d >= start && d < end) { const c = gameCredit(l); w.modEquiv += c.modEquiv; w.vigorous += c.vigorous; w.jumpContacts += c.jumps; }
      continue;
    }
    if (l.kind !== 'session') continue;
    const at = new Date(l.created_at);
    if (at < start || at >= end) continue;
    const s = l as SessionLog;
    w.sessions++;
    w.jumpContacts += s.jump_contacts;
    for (const c of s.cardio) { const cr = aerobicCredit(c.effort, c.minutes); w.modEquiv += cr.modEquiv; w.vigorous += cr.vigorous; }
    const done = s.sets.filter((x) => x.done);
    if (done.some((x) => { const e = types.get(x.exercise_id); return e && e.type === 'strength' && isHardSet(x); })) days.add(at.toDateString());
    if (done.some((x) => { const e = types.get(x.exercise_id); return e?.type === 'rehab' && REHAB_LADDERS.has(e.ladder); })) w.ankleBlocks++;
    if (done.some((x) => types.get(x.exercise_id)?.type === 'mobility')) w.mobility++;
  }
  w.strengthDays = days.size;
  return w;
}

const pct = (n: number, of: number) => Math.round((n / of) * 100);

interface Args {
  logs: LogRecord[]; lib: ExerciseLibrary; now: Date; ankleStage: AnkleStage; rehab: boolean;
}

/**
 * The live scorecard. It runs every time the app opens, so feedback is continuous.
 * It grades the last full weeks against his weekly targets and says so plainly.
 */
export function buildScorecard({ logs, lib, now, ankleStage, rehab }: Args): Scorecard {
  const sc = CONFIG.scorecard, w = CONFIG.weekly;
  const thisStart = startOfWeek(now);
  const lastStart = new Date(thisStart.getTime() - WEEK);
  const prevStart = new Date(lastStart.getTime() - WEEK);
  const thisWeek = summariseWeek(logs, lib, thisStart);
  const lastWeek = summariseWeek(logs, lib, lastStart);
  const weekBefore = summariseWeek(logs, lib, prevStart);

  const first = logs.length ? new Date(logs.map((l) => l.created_at).sort()[0]!) : null;
  const judgeable = (start: Date) => first !== null && first.getTime() <= start.getTime() + 2 * DAY;
  const lastOk = judgeable(lastStart), prevOk = judgeable(prevStart);
  const day = weekday(now);

  const trends = areaTrends(logs.filter((l): l is BenchmarkResult => l.kind === 'benchmark'));
  const trendOf = (a: BenchmarkArea): AreaTrend => trends.find((t) => t.area === a)!;
  const rows: AreaRow[] = [];

  const mk = (area: BenchmarkArea, status: AreaStatus, headline: string, fix: string | null, details: string[]): void => {
    const t = trendOf(area);
    let st = status, hl = headline, fx = fix;
    const bad = t.tests.find((x) => x.result.trend === 'declining');
    if (t.trend === 'declining' && bad && st !== 'locked') {
      st = 'failing';
      const r = bad.result;
      hl = `${AREA_LABEL[area]} is declining. Your ${bad.def.label.toLowerCase()}${bad.side ? ` (${bad.side})` : ''} has dropped against your own history.${r.askContext ? ' That is a big drop, so check it was not just a bad day, then retest in a week.' : ''}`;
      fx = fx ?? 'Retest in a week. If it is still down, this area gets priority in your plans until it holds.';
      details = [...details, `${bad.def.label}${bad.side ? ` (${bad.side})` : ''}: ${r.from?.toFixed(1)} to ${r.to?.toFixed(1)} ${bad.def.unit}`];
    } else if (t.trend === 'improving' && st === 'on_track') {
      hl += ' And your test results are improving.';
    }
    rows.push({ area, label: AREA_LABEL[area], status: st, headline: hl, fix: fx, details, trend: t.trend });
  };

  // ---- Cardio
  {
    const target = w.mvpaTargetMin;
    const missLast = lastWeek.modEquiv < target * sc.behindFraction, missPrev = weekBefore.modEquiv < target * sc.behindFraction;
    const expected = target * Math.min(1, (day - 1) / 7);
    const paceShort = day >= 4 && thisWeek.modEquiv < expected * sc.behindFraction;
    const need = Math.max(0, Math.round(target - thisWeek.modEquiv));
    const details = [`This week so far: ${Math.round(thisWeek.modEquiv)} of ${target} moderate-equivalent minutes`, `Last week: ${Math.round(lastWeek.modEquiv)} (${pct(lastWeek.modEquiv, target)}%)`, `Week before: ${Math.round(weekBefore.modEquiv)} (${pct(weekBefore.modEquiv, target)}%)`, `Hard minutes last week: ${Math.round(lastWeek.vigorous)}`];
    const fix = `You still need about ${need} moderate minutes this week. Two 25 minute walks or bike rides plus a couple of stair snacks covers most of it.`;
    if (lastOk && prevOk && missLast && missPrev) mk('aerobic', 'failing', 'Cardio is failing. Two weeks in a row well under the target.', fix, details);
    else if (lastOk && missLast) mk('aerobic', 'behind', 'Cardio is behind. Last week fell well short of the target.', fix, details);
    else if (paceShort) mk('aerobic', 'behind', 'Cardio is behind for this week so far.', fix, details);
    else if (!lastOk && thisWeek.modEquiv === 0) mk('aerobic', 'building', 'Cardio: nothing logged yet. The first full week sets the standard.', null, details);
    else mk('aerobic', 'on_track', 'Cardio is on track.', null, details);
  }

  // ---- Strength
  {
    const min = w.strengthDaysMin;
    const missLast = lastWeek.strengthDays < min, missPrev = weekBefore.strengthDays < min;
    const behindNow = day >= w.strengthPriorityFromWeekday && thisWeek.strengthDays < min;
    const details = [`This week so far: ${thisWeek.strengthDays} strength days (target ${min})`, `Last week: ${lastWeek.strengthDays}`, `Week before: ${weekBefore.strengthDays}`];
    const fix = `Do a strength session today or tomorrow. 30 minutes is enough, and it is the most useful thing you can do for the week.`;
    if (lastOk && prevOk && missLast && missPrev) mk('strength', 'failing', 'Strength is failing. Two weeks in a row under two sessions.', fix, details);
    else if (lastOk && missLast) mk('strength', 'behind', 'Strength is behind. Last week had fewer than two sessions.', fix, details);
    else if (behindNow) mk('strength', 'behind', 'Strength is behind for this week. It is already late in the week and you are under two sessions.', fix, details);
    else if (!lastOk && thisWeek.strengthDays === 0) mk('strength', 'building', 'Strength: nothing logged yet.', null, details);
    else mk('strength', 'on_track', 'Strength is on track.', null, details);
  }

  // ---- Power
  if (ankleStage < CONFIG.benchmarks.minAnkleStage.power) mk('power', 'locked', 'Power unlocks at ankle stage 3.', null, []);
  else {
    const none = lastOk && lastWeek.jumpContacts === 0 && (!prevOk || weekBefore.jumpContacts === 0);
    mk('power', none ? 'behind' : thisWeek.jumpContacts + lastWeek.jumpContacts > 0 ? 'on_track' : 'building',
      none ? 'Power is behind. No jumping or fast work for two weeks, and speed and power fade first.' : thisWeek.jumpContacts + lastWeek.jumpContacts > 0 ? 'Power work is happening.' : 'Power: nothing logged yet.',
      none ? 'Add a short jump block (3 sets of 3 to 6) at the start of your next leg session.' : null,
      [`Jump contacts this week: ${Math.round(thisWeek.jumpContacts)}`, `Last week: ${Math.round(lastWeek.jumpContacts)}`]);
  }

  // ---- Speed and agility
  if (ankleStage < CONFIG.benchmarks.minAnkleStage.speed_agility) mk('speed_agility', 'locked', 'Speed and agility unlock at ankle stage 4.', null, []);
  else mk('speed_agility', 'building', 'Speed and agility: tracked through your benchmark checks.', null, []);

  // ---- Balance and ankle
  {
    const need = rehab ? sc.ankleBlocksPerWeekRehabMin : CONFIG.ankle.maintenanceTimesPerWeek[0];
    const missLast = lastWeek.ankleBlocks < need, missPrev = weekBefore.ankleBlocks < need;
    const details = [`Ankle blocks this week: ${thisWeek.ankleBlocks}`, `Last week: ${lastWeek.ankleBlocks} (aim for ${need}+)`];
    const fix = rehab ? 'Do the ankle block today. It takes 5 to 7 minutes and it is what clears you for jumping and basketball.' : 'Do a short balance and calf block 2 to 3 times a week.';
    if (lastOk && prevOk && missLast && missPrev && rehab) mk('balance_ankle', 'failing', 'Ankle work is failing. Two weeks of skipping it while the ankle is still healing.', fix, details);
    else if (lastOk && missLast) mk('balance_ankle', 'behind', 'Ankle work is behind.', fix, details);
    else if (!lastOk && thisWeek.ankleBlocks === 0 && rehab) mk('balance_ankle', 'building', 'Ankle work: nothing logged yet.', null, details);
    else mk('balance_ankle', 'on_track', 'Ankle and balance work is on track.', null, details);
  }

  // ---- Mobility
  {
    const min = sc.mobilityPerWeekMin;
    const miss = lastOk && lastWeek.mobility < min && (!prevOk || weekBefore.mobility < min);
    mk('mobility', miss ? 'behind' : lastOk || thisWeek.mobility ? 'on_track' : 'building',
      miss ? 'Mobility is behind. Nothing for two weeks.' : lastOk || thisWeek.mobility ? 'Mobility is fine.' : 'Mobility: nothing logged yet.',
      miss ? 'Add a 5 minute hip and ankle stretch after any session.' : null,
      [`Mobility sessions this week: ${thisWeek.mobility}`, `Last week: ${lastWeek.mobility}`]);
  }

  // ---- Overall
  const failing = rows.filter((r) => r.status === 'failing');
  const behind = rows.filter((r) => r.status === 'behind');
  const improving = rows.filter((r) => r.trend === 'improving');
  const judged = rows.some((r) => r.status === 'on_track' || r.status === 'behind' || r.status === 'failing');
  const topRow = failing[0] ?? behind[0] ?? null;
  let verdict: Scorecard['verdict'], verdictText: string;
  if (!judged || (!lastOk && !logs.some((l) => l.kind === 'session'))) {
    verdict = 'building'; verdictText = 'Not enough yet to call a direction. Log your first week and this will start telling you straight.';
  } else if (failing.length) {
    verdict = 'declining';
    verdictText = failing.map((r) => r.headline).join(' ');
  } else if (behind.length) {
    verdict = 'holding';
    verdictText = `Slipping on ${behind.map((r) => r.label.toLowerCase()).join(' and ')}. Fix that this week or it turns into a decline.`;
  } else if (improving.length) {
    verdict = 'improving';
    verdictText = `Every area is on track and ${improving.map((r) => r.label.toLowerCase()).join(' and ')} ${improving.length > 1 ? 'are' : 'is'} getting better against your own history.`;
  } else {
    verdict = 'holding';
    verdictText = 'Everything is on track. A benchmark check will show whether you are actually improving.';
  }
  return { verdict, verdictText, topFix: topRow?.fix ?? null, rows, thisWeek, lastWeek, weekBefore };
}

export { AREAS };
