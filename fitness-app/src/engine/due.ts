import { CONFIG } from '../config';
import type { Exercise, Muscle } from '../types';
import { fractionalPerSet, type TrainingState } from './tracking';
import { recoveryHoursFor, type Learned } from './learned';
import { clamp } from './util';

const D = CONFIG.dose;

/** due = (target - sets done in last 7d) / target + recovery_factor  (rules B). */
export function dueScore(m: Muscle, state: TrainingState, learned: Learned, setsAdded = 0): number {
  const done = (state.setsDone7d[m] ?? 0) + setsAdded;
  const deficit = (D.weeklySetsTarget - done) / D.weeklySetsTarget;
  return deficit + recoveryFactor(m, state, learned);
}

/** min(1, hours since last hard session / personal recovery hours). Never trained hard = 1. */
export function recoveryFactor(m: Muscle, state: TrainingState, learned: Learned): number {
  const h = state.hoursSinceHard[m];
  if (h === undefined) return 1;
  return Math.min(1, h / recoveryHoursFor(m, learned));
}

/** Too fresh from a hard session: no sets within 0 to 2 RIR, only light technique or power work. */
export function isTooFreshForHard(m: Muscle, state: TrainingState, learned: Learned): boolean {
  const h = state.hoursSinceHard[m];
  if (h === undefined) return false;
  return h < D.hardRecoveryFraction * recoveryHoursFor(m, learned);
}

/** Exercise priority: sum of its muscles' due scores weighted prime 1.0, synergist 0.5. */
export function exerciseScore(
  ex: Exercise, state: TrainingState, learned: Learned, pending: Partial<Record<Muscle, number>> = {},
): number {
  let score = 0;
  for (const [m, w] of Object.entries(fractionalPerSet(ex)) as [Muscle, number][])
    score += w * dueScore(m, state, learned, pending[m] ?? 0);
  return score;
}

/** Pattern gap against weekly minimums (rules B). Positive means behind. */
export function patternGaps(state: TrainingState): Record<string, number> {
  const mins = D.patternMinPerWeek;
  const s = state.patternSets7d;
  const get = (...p: string[]) => p.reduce((a, k) => a + (s[k] ?? 0), 0);
  const gap = (need: number, have: number) => clamp((need - have) / need, 0, 1);
  return {
    squat_or_lunge: gap(mins.squat_or_lunge, get('squat', 'lunge')),
    hinge: gap(mins.hinge, get('hinge')),
    push: gap(mins.push, get('push_h', 'push_v')),
    pull: gap(mins.pull, get('pull_h', 'pull_v')),
    pull_horizontal: gap(mins.pull_horizontal_min, get('pull_h')),
    carry_or_antirot: gap(mins.carry_or_antirot, get('carry', 'core_antirot', 'core_antilateral')),
    calf_ankle: gap(mins.calf_ankle, get('calf_ankle')),
    rotator_cuff: gap(mins.rotator_cuff, get('cuff')),
  };
}

/** Which gap group an exercise helps fill. */
export function gapGroupsOf(ex: Exercise): string[] {
  const p = new Set(ex.patterns);
  const out: string[] = [];
  if (p.has('squat') || p.has('lunge')) out.push('squat_or_lunge');
  if (p.has('hinge')) out.push('hinge');
  if (p.has('push_h') || p.has('push_v')) out.push('push');
  if (p.has('pull_h') || p.has('pull_v')) out.push('pull');
  if (p.has('pull_h')) out.push('pull_horizontal');
  if (p.has('carry') || p.has('core_antirot') || p.has('core_antilateral')) out.push('carry_or_antirot');
  if (p.has('calf_ankle')) out.push('calf_ankle');
  if (p.has('cuff')) out.push('rotator_cuff');
  return out;
}

/** Plain-words summary of how covered each muscle is. Used by the progress view. */
export function coverageWord(m: Muscle, state: TrainingState): 'well covered' | 'okay' | 'behind' {
  const done = state.setsDone7d[m] ?? 0;
  if (done >= D.weeklySetsTarget * 0.8) return 'well covered';
  if (done >= D.minSets) return 'okay';
  return 'behind';
}
