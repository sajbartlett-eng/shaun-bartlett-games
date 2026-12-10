import { CONFIG } from '../config';
import type {
  AnkleGateEntry, AnkleStage, AnkleStatus, Exercise, Side,
} from '../types';
import { HOUR } from './util';

/** Number 0 to 4 used with `ankle_stage_min`. Unknown is treated as stage 1 until he tells us. */
export function ankleStageNumber(status: AnkleStatus): AnkleStage {
  switch (status) {
    case 'acute': return 0;
    case 'unknown':
    case 'stage1': return 1;
    case 'stage2': return 2;
    case 'stage3': return 3;
    default: return 4; // stage4 and cleared
  }
}

const ORDER: AnkleStatus[] = ['acute', 'stage1', 'stage2', 'stage3', 'stage4', 'cleared'];
export const nextStatus = (s: AnkleStatus): AnkleStatus => ORDER[Math.min(ORDER.indexOf(s) + 1, ORDER.length - 1)] ?? s;
export const prevStatus = (s: AnkleStatus): AnkleStatus => ORDER[Math.max(ORDER.indexOf(s) - 1, 0)] ?? s;

/** While stepped back, the effective stage is one lower. */
export function effectiveStage(status: AnkleStatus, stepBackUntil: Date | null, now: Date): AnkleStage {
  const base = ankleStageNumber(status);
  const stepped = stepBackUntil !== null && stepBackUntil > now;
  return Math.max(0, stepped ? base - 1 : base) as AnkleStage;
}

export const isRehab = (s: AnkleStatus) => s !== 'cleared';

/** Filter rule: stage gate plus a safety net for high ankle load work. */
export function ankleAllows(ex: Exercise, stage: AnkleStage): boolean {
  if (ex.ankle_stage_min > stage) return false;
  if (ex.ankle_load === 'high' && stage < CONFIG.ankle.sprintCutPlyoMinStage) return false;
  return true;
}

export interface StepBackDecision { stepBack: boolean; until: Date | null; reason: string | null }

/** IF next-morning pain is 3/10 or more OR swelling is worse, THEN step back one stage for 48 hours. */
export function checkStepBack(entry: Pick<AnkleGateEntry, 'pain_next_morning' | 'swelling'>, now: Date): StepBackDecision {
  const painHigh = (entry.pain_next_morning ?? 0) >= CONFIG.ankle.stepBackPain;
  const swollen = entry.swelling === 'worse';
  if (!painHigh && !swollen) return { stepBack: false, until: null, reason: null };
  return {
    stepBack: true,
    until: new Date(now.getTime() + CONFIG.ankle.stepBackHours * HOUR),
    reason: painHigh && swollen ? 'Pain and swelling are up' : painHigh ? 'Pain the next morning was 3 or more' : 'Swelling is worse',
  };
}

export interface GateCheck { label: string; ok: boolean | null } // null = not entered yet
export interface GateResult { fromStage: AnkleStatus; checks: GateCheck[]; met: boolean }

const other = (s: Side): Side => (s === 'left' ? 'right' : 'left');
const frac = (a?: number, b?: number): number | null => (a === undefined || b === undefined || b === 0 ? null : a / b);

/**
 * Gates to leave the current stage (rules F). Entered by him, compared with the other side.
 * `bad` is the injured side. Missing entries are null, and `met` needs every check true.
 */
export function evaluateGate(status: AnkleStatus, e: AnkleGateEntry, bad: Side | null): GateResult {
  const g = CONFIG.ankle.gates;
  const checks: GateCheck[] = [];
  const side = bad ?? 'left';
  const good = other(side);
  const yes = (v: boolean | null): boolean | null => v;
  const lte = (v: number | null | undefined, max: number): boolean | null => (v == null ? null : v <= max);
  const gte = (v: number | null | undefined, min: number): boolean | null => (v == null ? null : v >= min);

  const stage: AnkleStatus = status === 'unknown' ? 'stage1' : status;
  if (stage === 'acute' || stage === 'stage1') {
    checks.push({ label: 'Walking pain is 2 out of 10 or less', ok: lte(e.pain_during, g.stage1.walkingPainMax) });
    checks.push({ label: 'Swelling is not increasing day to day', ok: e.swelling === null ? null : e.swelling !== 'worse' });
  } else if (stage === 'stage2') {
    const k = e.knee_to_wall_cm;
    const diff = k[side] !== undefined && k[good] !== undefined ? (k[good] as number) - (k[side] as number) : null;
    checks.push({ label: 'Knee-to-wall within 2 cm of the other side', ok: diff === null ? null : diff <= g.stage2.kneeToWallSideDiffCmMax });
    checks.push({ label: '20 or more single-leg calf raises', ok: gte(e.sl_calf_raises[side], g.stage2.singleLegCalfRaisesMin) });
    const bal = frac(e.eyes_closed_balance_s[side], e.eyes_closed_balance_s[good]);
    checks.push({ label: 'Eyes-closed balance within about 80 percent of the other side', ok: bal === null ? null : bal >= g.stage2.eyesClosedBalanceFractionMin });
  } else if (stage === 'stage3') {
    checks.push({ label: 'Pain 2 out of 10 or less during exercise', ok: lte(e.pain_during, g.stage3.painMax) });
    checks.push({ label: 'Pain 2 out of 10 or less the next morning', ok: lte(e.pain_next_morning, g.stage3.painMax) });
    const calf = frac(e.sl_calf_raises[side], e.sl_calf_raises[good]);
    checks.push({ label: 'Calf raise reps at least 90 percent of the other side', ok: calf === null ? null : calf >= g.stage3.calfRaiseFractionMin });
    checks.push({ label: 'Hops feel confident', ok: yes(e.hop_confident) });
  } else if (stage === 'stage4') {
    const hop = frac(e.hop_distance_cm[side], e.hop_distance_cm[good]);
    const side_ = frac(e.side_hop_count[side], e.side_hop_count[good]);
    checks.push({ label: 'Single-leg hop distance at least 90 percent of the other side', ok: hop === null ? null : hop >= g.stage4.hopFractionMin });
    checks.push({ label: 'Side-hop count at least 90 percent of the other side', ok: side_ === null ? null : side_ >= g.stage4.sideHopFractionMin });
    checks.push({ label: 'Full practice without pain or giving way', ok: yes(e.full_practice_ok) });
  }
  return { fromStage: stage, checks, met: checks.length > 0 && checks.every((c) => c.ok === true) };
}

/**
 * Daily ankle block while below cleared. After cleared, 2 to 3 times per week for at least 6 months.
 * `blocksDoneThisWeek` and `daysSinceBlock` come from the logs.
 */
export function ankleBlockDue(status: AnkleStatus, blocksDoneThisWeek: number, daysSinceBlock: number | null): boolean {
  if (status === 'cleared') return blocksDoneThisWeek < CONFIG.ankle.maintenanceTimesPerWeek[0] || (daysSinceBlock ?? 99) >= 3;
  return daysSinceBlock === null || daysSinceBlock >= 1;
}
