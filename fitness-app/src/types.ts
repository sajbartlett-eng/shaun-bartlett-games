// Data model. Two kinds of saved data:
//  - Logs: append-only records, each with a unique id and created_at.
//  - Learned memory: keyed items, each with updated_at. Newer updated_at wins on merge.

export type Muscle =
  | 'quads' | 'glutes' | 'hamstrings' | 'adductors' | 'calves' | 'chest'
  | 'upper_back_lats' | 'front_delts' | 'side_delts' | 'rear_delts'
  | 'biceps' | 'triceps' | 'trunk' | 'rotator_cuff' | 'forearms_grip'
  | 'tibialis_peroneals';

export type Pattern =
  | 'squat' | 'hinge' | 'lunge' | 'single_leg' | 'push_h' | 'push_v' | 'pull_h' | 'pull_v'
  | 'carry' | 'core_antiext' | 'core_antirot' | 'core_antilateral' | 'calf_ankle'
  | 'cuff' | 'arms' | 'power' | 'jump' | 'balance' | 'cod' | 'mobility' | 'cardio';

export type Context = 'none' | 'dumbbell' | 'gym'; // none = office or bodyweight
export type PlanContext = 'home' | 'office' | 'gym';
export type ExerciseType = 'strength' | 'rehab' | 'power' | 'interval' | 'cardio' | 'mobility';
export type AnkleLoad = 'none' | 'low' | 'high';
export type AnkleStage = 0 | 1 | 2 | 3 | 4;

export interface Exercise {
  id: string;
  name: string;
  patterns: Pattern[];
  primary: Muscle[];
  secondary: Muscle[];
  contexts: Context[];
  ladder: string;
  rung: number;
  rep_range: [number, number] | null; // reps, or seconds for holds
  tempo: string | null;
  type: ExerciseType;
  ankle_stage_min: AnkleStage;
  ankle_load: AnkleLoad;
  office_ok: boolean;
  snack_ok: boolean;
  needs: string[];
  cue: string;
  image_ref: string | null; // free-exercise-db id, mapped later
  video_url: string | null; // only ever set from a clip the user pasted
  video_query: string;
  per_side?: boolean; // done one side then the other, so a set takes twice as long (filled from the plain-words data)
  // Cardio and interval entries only
  rpe_target?: [number, number];
  talk_test?: string;
  duration_min?: [number, number];
  hr_target?: [number, number] | null; // hidden until the heart rate device setting is on
}

export interface ExerciseLibrary {
  schema_version: number;
  muscles: Muscle[];
  exercises: Exercise[];
}

// ---------- Equipment ----------

export interface EquipmentInventory {
  confirmed: boolean; // false until he tells us. Unconfirmed means bodyweight variations only.
  dumbbells_kg: number[]; // distinct weights available, one dumbbell each
  has_step: boolean;
  has_bench: boolean;
  has_band: boolean;
  has_doorway_bar: boolean;
}

// ---------- Settings and status ----------

export type HeatRisk = 'low' | 'moderate' | 'high' | 'extreme';
export type AnkleStatus = 'unknown' | 'acute' | 'stage1' | 'stage2' | 'stage3' | 'stage4' | 'cleared';
export type Side = 'left' | 'right';
export type DayKind = 'home' | 'office' | 'gym';

export interface Settings {
  basketball_switch: boolean;
  heart_rate_device: boolean; // reveals hr fields when true
  heat_source: 'manual';
  heat_tool_url?: string; // Sports Heat Tool link he pastes, shown beside the heat selector
  injured_side: Side | null;
  day_defaults: Record<number, DayKind>; // weekday 1 (Mon) to 7 (Sun)
  can_change_clothes: boolean;
}

// ---------- Logs (append-only) ----------

interface LogBase {
  id: string; // unique, e.g. a ULID or uuid
  created_at: string; // ISO timestamp
}

export interface SetLog {
  exercise_id: string;
  set_index: number;
  reps: number | null; // or seconds for holds
  load_kg: number | null;
  rir: number | null;
  done: boolean;
  to_failure?: boolean; // final set taken to technical failure, used to learn his RIR rating
}

export interface CardioLog {
  exercise_id: string;
  minutes: number;
  effort: number; // 1 to 10
  outdoor: boolean;
}

export interface SessionLog extends LogBase {
  kind: 'session';
  context: PlanContext;
  format: 'block' | 'spread';
  planned_min: number;
  actual_min: number | null;
  sets: SetLog[];
  cardio: CardioLog[]; // cardio and interval work, with minutes and effort
  jump_contacts: number;
  bouts_planned: number | null; // spread mode only
  bouts_done: number | null;
  deload: boolean;
  session_effort: number | null; // 1 to 10
  heat: HeatRisk;
  heart_rate_avg: number | null; // hidden unless device setting is on
  notes: string | null;
  plan_reason: string;
}

export interface SorenessLog extends LogBase {
  kind: 'soreness';
  session_id: string;
  muscle: Muscle;
  rating: number; // 0 to 10
}

export interface ReadinessLog extends LogBase {
  kind: 'readiness';
  sleep: number; // 1 to 5
  soreness: number; // 1 very sore, 5 none
  stress: number; // 1 high, 5 low
  energy: number; // 1 to 5
  ankle_pain: number | null; // 0 to 10 while rehabbing
}

export type BenchmarkArea =
  | 'aerobic' | 'strength' | 'power' | 'speed_agility' | 'balance_ankle' | 'mobility';

export interface BenchmarkResult extends LogBase {
  kind: 'benchmark';
  area: BenchmarkArea;
  test: string; // e.g. 'broad_jump', 'knee_to_wall'
  side: Side | null;
  value: number;
  unit: string;
  load_kg: number | null;
  heat: HeatRisk;
  check?: 'quick' | 'full';
}

export interface AnkleGateEntry extends LogBase {
  kind: 'ankle_gate';
  pain_during: number | null;
  pain_next_morning: number | null;
  swelling: 'better' | 'same' | 'worse' | null;
  knee_to_wall_cm: Partial<Record<Side, number>>;
  sl_calf_raises: Partial<Record<Side, number>>;
  eyes_closed_balance_s: Partial<Record<Side, number>>;
  hop_distance_cm: Partial<Record<Side, number>>;
  side_hop_count: Partial<Record<Side, number>>;
  hop_confident: boolean | null;
  full_practice_ok: boolean | null; // full practice without pain or giving way
}

export interface ScheduledGame {
  date: string; // YYYY-MM-DD
  type: 'game' | 'practice' | 'shooting';
}

export interface GameLog extends LogBase {
  kind: 'game';
  date: string; // YYYY-MM-DD
  type: 'game' | 'practice' | 'shooting';
  duration_min: number;
  legs_sore_next_morning: number | null; // 0 to 10
  legs_sore_two_days: number | null;
}

export type LogRecord =
  | SessionLog | SorenessLog | ReadinessLog | BenchmarkResult | AnkleGateEntry | GameLog;
export type LogKind = LogRecord['kind'];

// ---------- Learned memory (keyed, newest updated_at wins) ----------

// Each setting is its own item, so changing one on the phone and another on the laptop both survive a sync.
export type SettingField = Exclude<keyof Settings, 'day_defaults'>;
type SettingMemory =
  & { [K in SettingField as `setting:${K}`]: Exclude<Settings[K], undefined> }
  & { [D in 1 | 2 | 3 | 4 | 5 | 6 | 7 as `setting:day_default:${D}`]: DayKind };

type FixedMemory = {
  equipment: EquipmentInventory;
  ankle_status: AnkleStatus;
  ankle_step_back_until: string; // ISO time, set when pain or swelling forces a step back
  basketball_schedule: ScheduledGame[];
  rtb_program: { start: string; active: boolean }; // return-to-basketball program
};
type PerMuscleMemory =
  & { [M in Muscle as `recovery_hours:${M}`]: number }
  & { [M in Muscle as `rir_bias:${M}`]: number }; // positive: he under-rates effort
type PerAreaMemory = { [A in BenchmarkArea as `trend:${A}`]: 'improving' | 'holding' | 'declining' };
type OpenMemory = {
  [k: `progression_rate:${string}`]: number; // per exercise or muscle, e1RM change per week
  [k: `baseline:${string}`]: { value: number; at: string }; // benchmark baselines
  [k: `video_clip:${string}`]: string; // exercise id to pasted url
  [k: `load:${string}`]: { load_kg: number; reps: number }; // last working load per exercise
};
export type MemoryValueMap = FixedMemory & SettingMemory & PerMuscleMemory & PerAreaMemory & OpenMemory;
export type MemoryKey = keyof MemoryValueMap;

export interface MemoryItem<K extends MemoryKey = MemoryKey> {
  key: K;
  value: MemoryValueMap[K];
  updated_at: string;
}

// ---------- Export file ----------
// One JSON file with everything. Tokens are never included.

export interface ExportFile {
  schema_version: number;
  exported_at: string;
  logs: LogRecord[];
  memory: MemoryItem[];
}
