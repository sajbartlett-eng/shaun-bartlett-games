import { CONFIG } from '../config';
import { DAY } from './util';

export interface DeloadInputs {
  now: Date;
  lastDeloadAt: Date | null;
  firstLogAt: Date | null; // so a new user is not told to deload on day one
  e1rmDrops: number; // key lifts with estimated 1RM down by the threshold
  lowReadinessDays: number; // days below his mean in the window
  effortAboveTargetConsistently: boolean;
  persistentJointPain: boolean;
}

export interface DeloadDecision { deload: boolean; planned: boolean; reasons: string[] }

/** Rules H. Reactive: two or more triggers. Planned: none in 8 weeks. */
export function decideDeload(i: DeloadInputs): DeloadDecision {
  const d = CONFIG.deload;
  const reasons: string[] = [];
  if (i.e1rmDrops >= d.e1rmDropLiftsNeeded) reasons.push('Your strength on key lifts has dipped');
  if (i.lowReadinessDays >= d.lowReadinessDaysNeeded) reasons.push('You have felt below your usual on several days');
  if (i.effortAboveTargetConsistently) reasons.push('Sessions keep feeling harder than planned');
  if (i.persistentJointPain) reasons.push('A joint has been sore for a while');
  if (reasons.length >= d.triggersNeeded) return { deload: true, planned: false, reasons };

  const since = i.lastDeloadAt ?? i.firstLogAt;
  if (since && (i.now.getTime() - since.getTime()) / DAY >= d.plannedAfterWeeksWithoutDeload * 7)
    return { deload: true, planned: true, reasons: ['It has been about 8 weeks since an easy week'] };
  return { deload: false, planned: false, reasons };
}

export const deloadSetFactor = () => CONFIG.deload.setFraction;
export const deloadRir = () => CONFIG.deload.rir[0];
