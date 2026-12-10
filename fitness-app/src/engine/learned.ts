import { CONFIG } from '../config';
import type { DayKind, MemoryItem, MemoryKey, Muscle, ScheduledGame, Settings, EquipmentInventory, AnkleStatus } from '../types';
import { DEFAULT_EQUIPMENT } from './equipment';

/** Everything the app has learned or been told, read out of memory items. */
export interface Learned {
  recoveryHours: Partial<Record<Muscle, number>>;
  rirBias: Partial<Record<Muscle, number>>; // in reps, positive = he under-rates effort
  loads: Record<string, { load_kg: number; reps: number }>;
  equipment: EquipmentInventory;
  settings: Settings;
  ankleStatus: AnkleStatus;
  ankleStepBackUntil: Date | null;
  schedule: ScheduledGame[];
  rtb: { start: string; active: boolean } | null;
}

export const DEFAULT_SETTINGS: Settings = {
  basketball_switch: CONFIG.defaults.basketballSwitch,
  heart_rate_device: CONFIG.defaults.heartRateDevice,
  heat_source: 'manual',
  injured_side: null,
  day_defaults: { 1: 'home', 2: 'home', 3: 'home', 4: 'home', 5: 'home', 6: 'home', 7: 'home' }, // he marks gym and office days
  can_change_clothes: false,
};

const UPPER: Muscle[] = ['chest', 'upper_back_lats', 'front_delts', 'side_delts', 'rear_delts',
  'biceps', 'triceps', 'trunk', 'rotator_cuff', 'forearms_grip'];

/** Starting recovery hours per muscle (rules B). Learning replaces these. */
export function recoveryPrior(m: Muscle): number {
  const p = CONFIG.dose.recoveryHoursPrior;
  if (m === 'quads' || m === 'glutes' || m === 'hamstrings' || m === 'calves') return p[m];
  if (m === 'adductors') return p.quads;
  if (UPPER.includes(m)) return p.upper;
  return CONFIG.dose.recoveryHoursDefault;
}

export const recoveryHoursFor = (m: Muscle, l: Learned) => l.recoveryHours[m] ?? recoveryPrior(m);

export function readLearned(items: MemoryItem[]): Learned {
  const out: Learned = {
    recoveryHours: {}, rirBias: {}, loads: {}, equipment: DEFAULT_EQUIPMENT,
    settings: { ...DEFAULT_SETTINGS, day_defaults: { ...DEFAULT_SETTINGS.day_defaults } }, ankleStatus: 'unknown', ankleStepBackUntil: null, schedule: [], rtb: null,
  };
  for (const it of items) {
    const k = it.key as MemoryKey;
    const v = it.value as never;
    if (k.startsWith('setting:day_default:')) out.settings.day_defaults[Number(k.slice(20))] = v as DayKind;
    else if (k.startsWith('setting:')) (out.settings as unknown as Record<string, unknown>)[k.slice(8)] = v;
    else if (k === 'equipment') out.equipment = v as EquipmentInventory;
    else if (k === 'ankle_status') out.ankleStatus = v as AnkleStatus;
    else if (k === 'ankle_step_back_until') out.ankleStepBackUntil = new Date(v as string);
    else if (k === 'rtb_program') out.rtb = v as { start: string; active: boolean };
    else if (k === 'basketball_schedule') out.schedule = v as ScheduledGame[];
    else if (k.startsWith('recovery_hours:')) out.recoveryHours[k.slice(15) as Muscle] = v as number;
    else if (k.startsWith('rir_bias:')) out.rirBias[k.slice(9) as Muscle] = v as number;
    else if (k.startsWith('load:')) out.loads[k.slice(5)] = v as { load_kg: number; reps: number };
  }
  return out;
}
