import { CONFIG } from '../config';
import type { HeatRisk } from '../types';

export interface HeatAdjustment {
  outdoorOk: boolean;
  preferCoolWindow: boolean;
  intervalVolumeFactor: number; // multiply outdoor interval volume
  longerRests: boolean;
  swapToIndoorOrStrength: boolean;
  notes: string[];
  stopRule: string;
}

const STOP_RULE = 'Dizziness, confusion, nausea, chills or you stop sweating: stop, cool down and get help.';

/** Rules I. Risk is chosen by him each day. */
export function heatAdjust(risk: HeatRisk): HeatAdjustment {
  const base = {
    outdoorOk: true, preferCoolWindow: false, intervalVolumeFactor: 1, longerRests: false,
    swapToIndoorOrStrength: false, notes: [] as string[], stopRule: STOP_RULE,
  };
  switch (risk) {
    case 'extreme':
      return { ...base, outdoorOk: false, preferCoolWindow: true, swapToIndoorOrStrength: true,
        notes: [`Extreme heat: train indoors in air conditioning, go before about ${CONFIG.heat.coolWindowBeforeHour} am or after sunset, or do strength or mobility instead.`] };
    case 'high':
      return { ...base, preferCoolWindow: true, longerRests: true,
        intervalVolumeFactor: 1 - CONFIG.heat.highCutOutdoorIntervalFraction,
        notes: ['High heat: keep the effort the same but do about a third less outdoor interval work, rest longer and go early in the morning.'] };
    case 'moderate':
      return { ...base, notes: ['Moderate heat: take rest breaks and drink regularly.'] };
    default:
      return base;
  }
}

/** Hot sessions are tagged and left out of fitness trends. */
export const countsForTrend = (heat: HeatRisk) => heat === 'low' || heat === 'moderate';
