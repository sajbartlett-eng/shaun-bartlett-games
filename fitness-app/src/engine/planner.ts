import { CONFIG } from '../config';
import type { BenchmarkArea, Exercise, ExerciseLibrary, HeatRisk, Muscle, PlanContext } from '../types';
import { effectiveStage, isRehab } from './ankle';
import { basketballConstraints, type BasketballConstraints } from './basketball';
import type { DeloadDecision } from './deload';
import { exerciseScore, gapGroupsOf, isTooFreshForHard, patternGaps, recoveryFactor } from './due';
import { allowed, availablePool, isLowerStrength, isOutdoor, substitute, type FilterCtx } from './filter';
import { itemWhy } from './explain';
import { heatAdjust, type HeatAdjustment } from './heat';
import type { Learned } from './learned';
import type { ReturnFactor } from './missed';
import {
  effortCue, effortFromRir, estimateMinutes, restSeconds, safeForFailure, type PlanItem,
} from './prescribe';
import { doubleProgression, isTimed, type ExerciseSession } from './progression';
import type { ReadinessResult } from './readiness';
import { fractionalPerSet, type TrainingState } from './tracking';
import { weeklyNeeds } from './weekly';
import { clamp } from './util';

const P = CONFIG.planner;

export type PlanMode = 'normal' | 'reduced' | 'minimum' | 'deload';
export type PlanFormat = 'block' | 'spread';

export interface PlanBlock { title: string; items: PlanItem[]; est_min: number; vigorous: boolean }
export interface Plan {
  format: PlanFormat;
  context: PlanContext;
  mode: PlanMode;
  minutes_requested: number;
  est_total_min: number;
  blocks: PlanBlock[];
  reason: string; // one or two plain sentences
  notes: string[]; // extra plain-words notes (heat, basketball, ankle, return)
  pending_sets: Partial<Record<Muscle, number>>; // fractional sets the plan adds, for previews
}

export interface PlanInput {
  lib: ExerciseLibrary;
  now: Date;
  context: PlanContext;
  minutes: number;
  format: PlanFormat;
  readiness: ReadinessResult | null;
  heat: HeatRisk;
  state: TrainingState;
  learned: Learned;
  history: Record<string, ExerciseSession[]>; // newest first
  deload: DeloadDecision;
  ret: ReturnFactor;
  ankleBlockDue: boolean;
  sessionsSinceFailureTest: number;
  spreadStillWorks: boolean;
  gamesPlayedThisWeek?: number;
  lastGameAt?: Date | null;
  areaPriority?: Partial<Record<BenchmarkArea, number>>; // from benchmark trends (rules K nudge)
  contactBudget?: number | null; // jump contacts left this week from the return program, if active
  exclude?: string[]; // exercise ids he swapped out today
}

const ANKLE_LADDERS = ['ankle_mob', 'eversion', 'calf', 'balance', 'hop'];
const LADDER_WORD: Record<string, string> = {
  squat_or_lunge: 'Squatting and lunging', hinge: 'Hip hinging', push: 'Pushing', pull: 'Pulling',
  pull_horizontal: 'Rowing', carry_or_antirot: 'Core and carrying', calf_ankle: 'Calf and ankle work',
  rotator_cuff: 'Shoulder health work',
};
const MUSCLE_GROUP: Partial<Record<Muscle, string>> = {
  quads: 'legs', glutes: 'legs', hamstrings: 'legs', calves: 'legs', adductors: 'legs',
  chest: 'chest and arms', triceps: 'chest and arms', biceps: 'chest and arms',
  upper_back_lats: 'back', rear_delts: 'back', front_delts: 'shoulders', side_delts: 'shoulders',
  trunk: 'core', rotator_cuff: 'shoulders',
};

// ------------------------------------------------------------------ items

function baseItem(ex: Exercise, kind: PlanItem['kind']): PlanItem {
  return {
    kind, exercise_id: ex.id, name: ex.name, sets: 1, reps: ex.rep_range, unit: isTimed(ex) ? 'seconds' : 'reps',
    rir: null, effort: 5, effort_cue: '', tempo: ex.tempo, rest_s: restSeconds(ex), load_kg: null, load_note: null,
    cue: ex.cue, talk_test: null, minutes: null, hr_target: ex.hr_target ?? null, est_min: 0,
    counts_toward_sets: false, jump_contacts: 0, to_failure_last_set: false, note: null,
  };
}

interface StrengthOpts { sets: number; rir: number; spread: boolean; loadFraction: number; gym: boolean }

function strengthItem(ex: Exercise, inp: PlanInput, pool: Exercise[], o: StrengthOpts): PlanItem {
  const sameLadder = pool.filter((e) => e.ladder === ex.ladder);
  const prog = doubleProgression({
    ex, sessions: inp.history[ex.id] ?? [], inv: inp.learned.equipment, sameLadder, gym: o.gym, loadFraction: o.loadFraction,
  });
  const e = prog.exercise;
  const it = baseItem(e, e.type === 'rehab' ? 'ankle' : 'strength');
  if (e.type !== 'rehab') it.kind = 'strength';
  it.sets = o.sets;
  it.reps = prog.repTarget;
  it.unit = isTimed(e) ? 'seconds' : 'reps';
  it.rir = o.rir;
  it.effort = effortFromRir(o.rir);
  it.effort_cue = effortCue(o.rir, 'strength');
  it.load_kg = prog.load_kg;
  it.load_note = prog.note;
  if (prog.slowTempo) it.tempo = 'lower 4 counts, pause 2 at the bottom, lift fast';
  it.counts_toward_sets = !o.spread || o.rir <= CONFIG.spread.snackStrengthMaxRir;
  it.est_min = estimateMinutes(e, o.sets, (prog.repTarget[0] + prog.repTarget[1]) / 2, it.rest_s);
  return it;
}

function powerItem(ex: Exercise): PlanItem {
  const it = baseItem(ex, 'power');
  it.sets = P.powerSets;
  it.rir = CONFIG.dose.power.minRir;
  it.effort = effortFromRir(it.rir);
  it.effort_cue = effortCue(null, 'power');
  it.rest_s = 90;
  const reps = ex.rep_range ?? [...CONFIG.dose.power.reps];
  it.reps = [reps[0], reps[1]];
  it.jump_contacts = ex.patterns.includes('jump') || ex.ladder === 'power' ? it.sets * reps[1] : 0;
  it.est_min = estimateMinutes(ex, it.sets, reps[1], it.rest_s);
  return it;
}

function rehabItem(ex: Exercise, sets = 2): PlanItem {
  const it = baseItem(ex, 'ankle');
  it.sets = sets;
  it.rir = 3;
  it.effort = 4;
  it.effort_cue = 'Slow and controlled. Easy to moderate.';
  it.rest_s = 30;
  const mid = ex.rep_range ? (ex.rep_range[0] + ex.rep_range[1]) / 2 : 10;
  it.est_min = estimateMinutes(ex, sets, mid, 30);
  it.counts_toward_sets = ex.type === 'rehab' && ex.primary.includes('calves');
  return it;
}

function cardioItem(ex: Exercise, minutes: number, effortCap: number | null, volumeFactor: number, heatNote: string | null): PlanItem {
  const it = baseItem(ex, 'cardio');
  const [rlo, rhi] = ex.rpe_target ?? [4, 5];
  const capped = effortCap !== null && effortCap < rlo;
  const effort = effortCap !== null ? Math.min(rhi, effortCap) : Math.round((rlo + rhi) / 2);
  const dur = ex.duration_min ?? [10, 60];
  const mins = Math.max(1, Math.round(Math.min(minutes * volumeFactor, dur[1])));
  it.unit = 'minutes';
  it.reps = null;
  it.minutes = mins;
  it.effort = effort;
  it.effort_cue = capped ? 'Brisk but not sweaty.' : effort >= CONFIG.weekly.vigorousEffortMin ? 'Hard. You should only manage a few words.' : 'Easy and steady. You could chat in full sentences.';
  it.talk_test = capped ? 'Short sentences' : ex.talk_test ?? null;
  it.rest_s = 0;
  it.est_min = mins;
  it.note = heatNote;
  return it;
}

const sumMin = (items: PlanItem[]) => items.reduce((a, i) => a + i.est_min, 0);

// ------------------------------------------------------------------ ankle block

/**
 * One exercise per ankle ladder. Within the newest stage of a ladder the choice rotates:
 * the one done longest ago goes first, so the block changes from day to day at the same difficulty.
 * `lastDone` returns a timestamp, 0 for never done.
 */
function buildAnkleItems(pool: Exercise[], stage: number, minutes: number, lastDone: (e: Exercise) => number): PlanItem[] {
  const picks: Exercise[] = [];
  for (const ladder of ANKLE_LADDERS) {
    const cands = pool.filter((e) => e.ladder === ladder && (e.type === 'rehab' || e.type === 'mobility') && e.ankle_stage_min <= stage);
    if (!cands.length) continue;
    const top = Math.max(...cands.map((e) => e.ankle_stage_min));
    const tier = cands.filter((e) => e.ankle_stage_min === top);
    tier.sort((a, b) => lastDone(a) - lastDone(b) || a.rung - b.rung || a.id.localeCompare(b.id));
    picks.push(tier[0]!);
  }
  const items: PlanItem[] = [];
  for (const ex of picks) {
    const it = rehabItem(ex);
    if (sumMin(items) + it.est_min > minutes + 1) break;
    items.push(it);
  }
  return items;
}

// ------------------------------------------------------------------ strength selection

interface PickOpts { max: number; minutes: number; snackOnly: boolean; skipLadders: Set<string>; lowerOk: boolean }

function pickStrength(inp: PlanInput, pool: Exercise[], o: PickOpts, setsFor: (e: Exercise) => number, rirFor: (e: Exercise) => number, gym: boolean): { items: PlanItem[]; pending: Partial<Record<Muscle, number>> } {
  const gaps = patternGaps(inp.state);
  const pending: Partial<Record<Muscle, number>> = {};
  const items: PlanItem[] = [];
  const used = new Set(o.skipLadders);
  let left = o.minutes;

  const cands = pool.filter((e) => e.type === 'strength' && (!o.snackOnly || e.snack_ok) && !ANKLE_LADDERS.includes(e.ladder));
  const fresh = (e: Exercise) => !e.primary.some((m) => isTooFreshForHard(m, inp.state, inp.learned));

  while (items.length < o.max && left >= 2) {
    let best: { e: Exercise; score: number } | null = null;
    for (const e of cands) {
      if (used.has(e.ladder) || !fresh(e)) continue;
      if (!o.lowerOk && isLowerStrength(e)) continue;
      let score = exerciseScore(e, inp.state, inp.learned, pending);
      for (const g of gapGroupsOf(e)) score += (gaps[g] ?? 0) * 0.75;
      score -= e.rung * 0.02; // tie-break toward easier rungs when equal
      if (!best || score > best.score) best = { e, score };
    }
    if (!best) break;
    const e = best.e;
    const sets = setsFor(e);
    const it = strengthItem(e, inp, pool, { sets, rir: rirFor(e), spread: o.snackOnly, loadFraction: inp.ret.loadFraction, gym });
    if (it.est_min > left) {
      const fewer = Math.max(1, sets - 1);
      if (fewer === sets) break;
      const shorter = strengthItem(e, inp, pool, { sets: fewer, rir: rirFor(e), spread: o.snackOnly, loadFraction: inp.ret.loadFraction, gym });
      if (shorter.est_min > left) { used.add(e.ladder); continue; }
      items.push(shorter);
      left -= shorter.est_min;
    } else {
      items.push(it);
      left -= it.est_min;
    }
    used.add(e.ladder);
    const chosen = items[items.length - 1]!;
    const real = pool.find((x) => x.id === chosen.exercise_id) ?? e;
    if (chosen.counts_toward_sets)
      for (const [m, f] of Object.entries(fractionalPerSet(real)) as [Muscle, number][])
        pending[m] = (pending[m] ?? 0) + f * chosen.sets;
  }
  return { items, pending };
}

// ------------------------------------------------------------------ cardio choice

function chooseCardio(inp: PlanInput, pool: Exercise[], minutes: number, mode: PlanMode, heat: HeatAdjustment, stage: number, office: boolean): PlanItem | null {
  if (minutes < 5) return null;
  const needs = weeklyNeeds(inp.state);
  const byId = (id: string) => pool.find((e) => e.id === id);
  const cap = office && !inp.learned.settings.can_change_clothes ? CONFIG.spread.officeEffortCap : null;
  const heatNote = heat.notes[0] ?? null;
  const hardLeft = CONFIG.intensity.vigorousHardMinutesPerWeek[1] - inp.state.vigorousThisWeek;
  const wantHard = mode === 'normal' && !office && minutes >= 20 && (needs.vigorousBehind || inp.state.modEquivThisWeek === 0) && hardLeft > 5;

  if (wantHard) {
    const four = byId('intervals_4x4');
    const tt = byId('intervals_30_30');
    const fits = (e?: Exercise) => (e && minutes * heat.intervalVolumeFactor >= (e.duration_min?.[0] ?? 0) ? e : undefined);
    const pick = (minutes >= 35 ? fits(four) : undefined) ?? fits(tt) ?? fits(four);
    if (pick) return cardioItem(pick, minutes, null, heat.intervalVolumeFactor, heatNote);
  }
  const order = office ? ['brisk_walk_snack', 'stairs_snack', 'walk_z2']
    : stage < 3 ? ['bike_z2', 'walk_z2'] : heat.outdoorOk ? ['run_z2', 'walk_z2', 'bike_z2'] : ['bike_z2', 'walk_z2'];
  for (const id of order) {
    const ex = byId(id);
    if (ex) return cardioItem(ex, minutes, cap, 1, isOutdoor(ex) ? heatNote : null);
  }
  const any = pool.find((e) => e.type === 'cardio');
  return any ? cardioItem(any, minutes, cap, 1, heatNote) : null;
}

// ------------------------------------------------------------------ reason

function buildReason(inp: PlanInput, items: PlanItem[], mode: PlanMode, cardio: boolean): string {
  const gaps = patternGaps(inp.state);
  const touched = new Set<string>();
  for (const it of items) {
    const ex = inp.lib.exercises.find((e) => e.id === it.exercise_id);
    if (ex) gapGroupsOf(ex).forEach((g) => touched.add(g));
  }
  const behind = Object.entries(gaps).filter(([g, v]) => v > 0 && touched.has(g) && g !== 'pull_horizontal')
    .sort((a, b) => b[1] - a[1]).slice(0, 2).map(([g]) => LADDER_WORD[g]!);
  const rested = new Set<string>();
  for (const it of items) {
    const ex = inp.lib.exercises.find((e) => e.id === it.exercise_id);
    for (const m of ex?.primary ?? []) {
      const word = MUSCLE_GROUP[m];
      if (word && recoveryFactor(m, inp.state, inp.learned) >= 1) rested.add(word);
    }
  }
  const parts: string[] = [];
  if (mode === 'deload') parts.push('This is an easy week to let your body catch up, so same exercises with about half the sets.');
  else if (mode === 'minimum') parts.push('You are running low today, so this is gentle: ankle, mobility and easy movement.');
  else if (behind.length) {
    const lead = behind.length === 2 ? `${behind[0]} and ${behind[1]!.toLowerCase()} are` : `${behind[0]} is`;
    const r = [...rested].slice(0, 2);
    parts.push(`${lead} behind this week${r.length ? ` and your ${r.join(' and ')} are rested` : ''}.`);
  } else if (items.some((i) => i.kind === 'strength')) parts.push('Everything is fairly even this week, so this keeps it balanced.');
  if (cardio && mode !== 'minimum') {
    const n = weeklyNeeds(inp.state);
    parts.push(n.shortfall30 ? 'Your movement minutes are behind for the week, so this adds easy cardio rather than a long make-up session.'
      : n.vigorousBehind ? 'You are light on hard efforts this week, so some of the cardio gets your breathing up.' : 'Easy cardio keeps your weekly minutes on track.');
  }
  if (!parts.length) parts.push('A light, balanced day.');
  return parts.slice(0, 2).join(' ');
}

// ------------------------------------------------------------------ main builder

export function buildPlan(inp: PlanInput): Plan {
  const { learned } = inp;
  const stage = effectiveStage(learned.ankleStatus, learned.ankleStepBackUntil, inp.now);
  const heat = heatAdjust(inp.heat);
  const lastGame = inp.lastGameAt ?? null;
  const bb = basketballConstraints(learned.settings.basketball_switch, learned.schedule, inp.now, inp.gamesPlayedThisWeek ?? 0, lastGame);
  const fctx: FilterCtx = { context: inp.context, equipment: learned.equipment, ankleStage: stage, bb, heat };
  const skipped = new Set(inp.exclude ?? []);
  const pool = availablePool(inp.lib, fctx).filter((e) => !skipped.has(e.id));

  let mode: PlanMode = 'normal';
  if (inp.deload.deload) mode = 'deload';
  else if (inp.readiness?.band === 'minimum') mode = 'minimum';
  else if (inp.readiness?.band === 'reduced') mode = 'reduced';

  const notes: string[] = [...heat.notes, ...bb.notes];
  if (inp.ret.note) notes.push(inp.ret.note);
  if (!learned.equipment.confirmed && inp.context === 'home') notes.push('Tell the app your dumbbell weights in Settings. Until then home sessions use bodyweight moves.');
  if (isRehab(learned.ankleStatus) && learned.ankleStatus === 'unknown') notes.push('Set your ankle stage so the right exercises show up. Until then it plays safe.');
  if (learned.ankleStepBackUntil && learned.ankleStepBackUntil > inp.now) notes.push('Your ankle is on a short step back, so work is a notch easier for 48 hours.');

  let format = inp.format;
  if (format === 'spread' && !inp.spreadStillWorks) {
    format = 'block';
    notes.push('Spread days have not been getting finished lately, so this is one block. Adherence beats format.');
  }

  const office = inp.context === 'office';
  const gym = inp.context === 'gym';
  const extraRir = (inp.readiness?.extraRir ?? 0) + inp.ret.extraRir;
  const setFactor = (mode === 'deload' ? CONFIG.deload.setFraction : 1) * inp.ret.setFraction;
  const cut = inp.readiness?.setsCutPerExercise ?? 0;
  const setsFor = (_e: Exercise) => clamp(Math.round(P.defaultSets * setFactor) - cut, 1, P.maxSets);
  const rirFor = (e: Exercise) => {
    let r = P.defaultRir + extraRir;
    if (mode === 'deload') r = Math.max(r, CONFIG.deload.rir[0]);
    if (bb.active && isLowerStrength(e)) r = Math.max(r, CONFIG.dose.rirLowerBodyNearBasketball[0] + 1);
    return r;
  };

  const blocks: PlanBlock[] = [];
  const pending: Partial<Record<Muscle, number>> = {};
  const addPending = (p: Partial<Record<Muscle, number>>) => { for (const [m, v] of Object.entries(p)) pending[m as Muscle] = (pending[m as Muscle] ?? 0) + (v ?? 0); };

  if (format === 'spread') {
    buildSpread(inp, pool, mode, heat, stage, office, setsFor, rirFor, gym, blocks, addPending);
  } else {
    buildBlock(inp, pool, mode, heat, stage, office, bb, setsFor, rirFor, gym, blocks, addPending);
  }

  // Learning aid: one safe exercise ends in a to-failure set every few sessions
  if (inp.sessionsSinceFailureTest >= P.failureTestEverySessions && mode === 'normal') {
    const target = blocks.flatMap((b) => b.items).find((i) => i.kind === 'strength' && inp.lib.exercises.find((e) => e.id === i.exercise_id && safeForFailure(e)));
    if (target) { target.to_failure_last_set = true; target.note = 'Last set: go until you cannot do another good rep. The app uses this to learn how you rate your effort.'; }
  }

  // Office without a change of clothes: effort numbers never exceed 6 (rules C). The reps-left cue still applies.
  if (office && !learned.settings.can_change_clothes)
    for (const it of blocks.flatMap((b) => b.items)) it.effort = Math.min(it.effort, CONFIG.spread.officeEffortCap);

  const all = blocks.flatMap((b) => b.items);
  for (const it of all) it.why = itemWhy(it, inp.lib.exercises.find((e) => e.id === it.exercise_id), inp.state, stage);
  const hasCardio = all.some((i) => i.kind === 'cardio');
  return {
    format, context: inp.context, mode, minutes_requested: inp.minutes,
    est_total_min: Math.round(blocks.reduce((a, b) => a + b.est_min, 0)),
    blocks, reason: buildReason(inp, all, mode, hasCardio), notes, pending_sets: pending,
  };
}

// ------------------------------------------------------------------ block format

function buildBlock(
  inp: PlanInput, pool: Exercise[], mode: PlanMode, heat: HeatAdjustment, stage: number, office: boolean,
  bb: BasketballConstraints, setsFor: (e: Exercise) => number, rirFor: (e: Exercise) => number, gym: boolean,
  blocks: PlanBlock[], addPending: (p: Partial<Record<Muscle, number>>) => void,
) {
  let left = inp.minutes;
  const needs = weeklyNeeds(inp.state);

  // 1. Ankle block (daily while rehabbing, otherwise 2 to 3 a week)
  const ankleOn = inp.ankleBlockDue;
  if (ankleOn) {
    const mins = left < 20 ? P.ankleBlockMinShort : P.ankleBlockMin;
    const items = buildAnkleItems(pool, stage, mins, (e) => inp.history[e.id]?.[0]?.at.getTime() ?? 0);
    if (items.length) {
      blocks.push({ title: 'Ankle block', items, est_min: Math.round(sumMin(items)), vigorous: false });
      left -= sumMin(items);
    }
  }

  // 2. Minimum mode: easy movement only
  if (mode === 'minimum') {
    const cardio = chooseCardio(inp, pool, Math.max(0, left), mode, heat, stage, office);
    const mob = pool.find((e) => e.type === 'mobility');
    const items: PlanItem[] = [];
    if (mob) { const m = baseItem(mob, 'mobility'); m.sets = 2; m.rir = null; m.effort = 3; m.effort_cue = 'Gentle. Stretch, do not strain.'; m.est_min = 3; items.push(m); left -= 3; }
    if (cardio) items.push({ ...cardio, minutes: Math.min(cardio.minutes ?? 0, Math.max(5, left)), est_min: Math.min(cardio.est_min, Math.max(5, left)) });
    if (items.length) blocks.push({ title: 'Easy day', items, est_min: Math.round(sumMin(items)), vigorous: false });
    return;
  }

  // 3. Split what is left between strength and cardio by how far behind each is
  const bbNoLegs = bb.active && bb.upperOnlyToday;
  let cardioMin = 0;
  if (left > P.shortSessionMax) {
    const s = needs.strengthNeed + (needs.strengthPriority ? 0.5 : 0);
    const a = needs.aerobicNeed + (inp.areaPriority?.aerobic ?? 0) * 0.5;
    const share = s + a === 0 ? 0.4 : a / (s + a);
    cardioMin = Math.round((left * clamp(share, CONFIG.planner.mixedMinCardioShare, CONFIG.planner.mixedMaxCardioShare)) / 5) * 5;
    if (needs.shortfall30) cardioMin = Math.min(cardioMin, 15);
    if (cardioMin < P.cardioMinMinutes) cardioMin = 0;
  } else if (needs.aerobicNeed > needs.strengthNeed && !needs.strengthPriority) {
    cardioMin = Math.floor(left);
  }
  const mobilityWanted = mode !== 'deload' && inp.minutes >= 40
    && (inp.state.mobilityThisWeek < CONFIG.scorecard.mobilityPerWeekMin || (inp.areaPriority?.mobility ?? 0) > 0);
  const mobMin = mobilityWanted ? 4 : 0;
  const strengthMin = left - cardioMin - mobMin;

  // 4. Power first (fresh), then strength
  const strengthItems: PlanItem[] = [];
  const includePower = stage >= CONFIG.ankle.sprintCutPlyoMinStage && bb.plyoAllowed && !bbNoLegs && mode === 'normal'
    && inp.minutes >= 30 && !office
    && (inp.contactBudget != null ? inp.contactBudget >= 10 : inp.state.jumpContacts7d < P.powerContactTarget7d * ((inp.areaPriority?.power ?? 0) > 0 ? 2 : 1));
  let strengthBudget = strengthMin;
  if (includePower) {
    const cands = pool.filter((e) => e.type === 'power' && e.ankle_stage_min <= stage && !e.patterns.includes('cod'));
    cands.sort((a, b) => a.rung - b.rung);
    const ex = cands[0];
    if (ex) {
      const it = powerItem(ex);
      if (inp.contactBudget != null && it.jump_contacts > inp.contactBudget) {
        // Return program: keep this week's jump contacts inside the range
        let per = Math.max(1, it.reps?.[1] ?? 5);
        if (per > inp.contactBudget) { // even one set is too many: shorten the set instead
          per = Math.floor(inp.contactBudget);
          it.reps = [Math.min(it.reps?.[0] ?? per, per), per];
        }
        it.sets = Math.max(1, Math.floor(inp.contactBudget / per));
        it.jump_contacts = it.sets * per;
        it.est_min = estimateMinutes(ex, it.sets, per, it.rest_s);
        it.note = 'Jump count is capped by your return-to-basketball plan this week.';
      }
      strengthItems.push(it); strengthBudget -= it.est_min;
    }
  }
  const skip = new Set<string>(ANKLE_LADDERS);
  const sel = pickStrength(inp, pool, {
    max: P.maxStrengthExercises, minutes: strengthBudget, snackOnly: office, skipLadders: skip, lowerOk: !bbNoLegs && bb.heavyLowerAllowed,
  }, setsFor, rirFor, gym);
  strengthItems.push(...sel.items);
  addPending(sel.pending);
  if (strengthItems.length) blocks.push({ title: office ? 'Office strength' : 'Strength', items: strengthItems, est_min: Math.round(sumMin(strengthItems)), vigorous: false });

  // 5. Mobility: the least recently done stretch, a few minutes
  if (mobilityWanted) {
    const last = (e: Exercise) => inp.history[e.id]?.[0]?.at.getTime() ?? 0;
    const mob = pool.filter((e) => e.type === 'mobility').sort((a, b) => last(a) - last(b))[0];
    if (mob) {
      const m = baseItem(mob, 'mobility');
      m.sets = 2; m.rir = null; m.effort = 3; m.effort_cue = 'Gentle. Stretch, do not strain.'; m.rest_s = 0;
      m.est_min = mobMin; m.counts_toward_sets = false;
      blocks.push({ title: 'Mobility', items: [m], est_min: mobMin, vigorous: false });
    }
  }

  // 6. Cardio
  if (cardioMin > 0) {
    const c = chooseCardio(inp, pool, cardioMin, mode, heat, stage, office);
    if (c) blocks.push({ title: c.effort >= CONFIG.weekly.vigorousEffortMin ? 'Hard cardio' : 'Easy cardio', items: [c], est_min: c.est_min, vigorous: c.effort >= CONFIG.weekly.vigorousEffortMin });
  }
}

// ------------------------------------------------------------------ spread format

function buildSpread(
  inp: PlanInput, pool: Exercise[], mode: PlanMode, heat: HeatAdjustment, stage: number, office: boolean,
  setsFor: (e: Exercise) => number, rirFor: (e: Exercise) => number, gym: boolean,
  blocks: PlanBlock[], addPending: (p: Partial<Record<Muscle, number>>) => void,
) {
  const [bMin, bMax] = CONFIG.spread.officeBouts;
  const maxBout = office ? P.spreadBoutMax.office : P.spreadBoutMax.other;
  const n = clamp(Math.round(inp.minutes / P.snackBoutMinutesDefault), bMin, bMax);
  const boutMin = clamp(inp.minutes / n, CONFIG.spread.officeBoutMinutes[0], maxBout);
  const cap = office && !inp.learned.settings.can_change_clothes ? CONFIG.spread.officeEffortCap : null;

  const snackCardio = pool.filter((e) => e.type === 'cardio' && e.snack_ok);
  const calm = mode === 'minimum';
  const strengthSkip = new Set<string>(ANKLE_LADDERS);
  const pendingAll: Partial<Record<Muscle, number>> = {};
  let ankleDone = !inp.ankleBlockDue;

  for (let i = 0; i < n; i++) {
    const vigorousSlot = i % 2 === 0 && snackCardio.length > 0 && !calm;
    if (vigorousSlot) {
      const pref = ['stairs_snack', 'brisk_walk_snack'];
      const ex = pref.map((id) => snackCardio.find((e) => e.id === id)).find(Boolean) ?? snackCardio[0]!;
      const walkOnly = heat.outdoorOk === false && isOutdoor(ex);
      if (!walkOnly) {
        const dur = ex.duration_min ?? [2, 3];
        const c = cardioItem(ex, Math.min(dur[1], boutMin), cap, 1, heat.notes[0] ?? null);
        const rounds = Math.max(1, Math.round((boutMin + 1) / ((c.minutes ?? 1) + 1)));
        c.sets = rounds; c.est_min = rounds * (c.minutes ?? 1) + (rounds - 1);
        blocks.push({ title: `Bout ${i + 1}: ${c.effort >= CONFIG.weekly.vigorousEffortMin ? 'hard effort' : c.effort <= 4 ? 'easy walk' : 'brisk effort'}`, items: [c], est_min: c.est_min, vigorous: c.effort >= CONFIG.weekly.vigorousEffortMin });
        continue;
      }
    }
    // Strength or balance mini-circuit
    const items: PlanItem[] = [];
    let left = boutMin;
    if (!ankleDone) {
      const a = buildAnkleItems(pool.filter((e) => e.snack_ok || !office), stage, Math.min(left, 4), (e) => inp.history[e.id]?.[0]?.at.getTime() ?? 0);
      items.push(...a); left -= sumMin(a); ankleDone = a.length > 0 ? true : ankleDone;
    }
    if (!calm && left >= 2) {
      const sel = pickStrength({ ...inp, state: { ...inp.state, setsDone7d: addTo(inp.state.setsDone7d, pendingAll) } }, pool,
        { max: 2, minutes: left, snackOnly: true, skipLadders: strengthSkip, lowerOk: true },
        () => 2, () => Math.max(CONFIG.spread.snackStrengthMaxRir, 3), gym);
      items.push(...sel.items);
      for (const [m, v] of Object.entries(sel.pending)) pendingAll[m as Muscle] = (pendingAll[m as Muscle] ?? 0) + (v ?? 0);
      sel.items.forEach((it) => strengthSkip.add(pool.find((e) => e.id === it.exercise_id)?.ladder ?? it.exercise_id));
    }
    if (items.length) blocks.push({ title: `Bout ${i + 1}: mini circuit`, items, est_min: Math.max(1, Math.round(sumMin(items))), vigorous: false });
  }
  addPending(pendingAll);
}

function addTo(base: Partial<Record<Muscle, number>>, extra: Partial<Record<Muscle, number>>) {
  const out = { ...base };
  for (const [m, v] of Object.entries(extra)) out[m as Muscle] = (out[m as Muscle] ?? 0) + (v ?? 0);
  return out;
}

export { allowed, substitute };
