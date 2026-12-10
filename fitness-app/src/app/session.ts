import { byId, library } from '../data/library';
import type { Plan } from '../engine';
import type { PlanContext, SessionLog, SetLog } from '../types';
import { getMeta, putMeta } from '../storage/db';
import type { App, TodayPrefs } from './state';
import { uid } from './state';

export interface DraftSet { done: boolean; reps: number | null; load: number | null; rir: number | null }
export interface DraftItem {
  exercise_id: string; name: string; kind: string; unit: string; planned: string;
  sets: DraftSet[]; minutes: number | null; rounds: number; effort: number | null; outdoor: boolean;
  to_failure_last_set: boolean; jump_per_set: number; est_min: number;
}
export interface DraftBlock { title: string; items: DraftItem[] }
export interface Draft {
  started_at: string; format: 'block' | 'spread'; context: PlanContext; minutes: number; heat: TodayPrefs['heat'];
  mode: string; reason: string; blocks: DraftBlock[]; effort: number | null; finishing: boolean;
}

const OUTDOOR = new Set(['walk_z2', 'run_z2', 'brisk_walk_snack', 'sprint_intervals', 'court_conditioning']);

/** Turns a plan into a log draft, prefilled with the plan so he only edits what differs. */
export function draftFromPlan(plan: Plan, prefs: TodayPrefs): Draft {
  return {
    started_at: new Date().toISOString(), format: plan.format, context: plan.context, minutes: plan.minutes_requested,
    heat: prefs.heat, mode: plan.mode, reason: plan.reason, effort: null, finishing: false,
    blocks: plan.blocks.map((b) => ({
      title: b.title,
      items: b.items.map((it) => {
        const cardio = it.kind === 'cardio';
        return {
          exercise_id: it.exercise_id, name: it.name, kind: it.kind, unit: it.unit,
          planned: cardio ? `${it.sets > 1 ? `${it.sets} rounds of ` : ''}${it.minutes} min` : `${it.sets} x ${it.reps ? (it.reps[0] === it.reps[1] ? it.reps[0] : `${it.reps[0]} to ${it.reps[1]}`) : ''}`,
          sets: Array.from({ length: cardio ? 1 : it.sets }, () => ({ done: false, reps: it.reps ? it.reps[0] : null, load: it.load_kg, rir: it.rir })),
          minutes: cardio ? it.minutes : null, rounds: cardio ? it.sets : 1, effort: cardio ? it.effort : null,
          outdoor: OUTDOOR.has(it.exercise_id), to_failure_last_set: it.to_failure_last_set, jump_per_set: it.jump_contacts && it.sets ? it.jump_contacts / it.sets : 0,
          est_min: it.est_min,
        };
      }),
    })),
  };
}

/** Builds the saved log from a draft. Undone sets are kept with done=false so skipped work is visible. */
export function sessionFromDraft(d: Draft, now = new Date()): SessionLog {
  const sets: SetLog[] = [];
  const cardio: SessionLog['cardio'] = [];
  let actual = 0, jumps = 0;
  for (const b of d.blocks) for (const it of b.items) {
    const ex = byId.get(it.exercise_id);
    if (it.kind === 'cardio') {
      if (it.sets[0]?.done) { cardio.push({ exercise_id: it.exercise_id, minutes: (it.minutes ?? 0) * it.rounds, effort: it.effort ?? 5, outdoor: it.outdoor }); actual += it.est_min; }
      continue;
    }
    it.sets.forEach((s, i) => {
      const last = i === it.sets.length - 1;
      sets.push({ exercise_id: it.exercise_id, set_index: i, reps: s.reps, load_kg: s.load, rir: s.rir, done: s.done,
        ...(it.to_failure_last_set && last && s.done ? { to_failure: true, rir: 0 } : {}) });
      if (s.done) jumps += it.jump_per_set;
    });
    const doneShare = it.sets.filter((s) => s.done).length / Math.max(1, it.sets.length);
    actual += it.est_min * doneShare;
    void ex;
  }
  const blocksDone = d.blocks.filter((b) => b.items.length && b.items.every((it) => it.sets.every((s) => s.done))).length;
  return {
    id: uid(), created_at: now.toISOString(), kind: 'session', context: d.context, format: d.format, planned_min: d.minutes,
    actual_min: Math.round(actual), sets, cardio, jump_contacts: Math.round(jumps),
    bouts_planned: d.format === 'spread' ? d.blocks.length : null, bouts_done: d.format === 'spread' ? blocksDone : null,
    deload: d.mode === 'deload', session_effort: d.effort, heat: d.heat, heart_rate_avg: null, notes: null, plan_reason: d.reason,
  };
}

export const loadDraft = async (app: App): Promise<Draft | null> => {
  const raw = await getMeta(app.db, 'session_draft');
  return raw ? (JSON.parse(raw) as Draft) : null;
};
export const saveDraft = (app: App, d: Draft | null) => putMeta(app.db, 'session_draft', d ? JSON.stringify(d) : '');

export const doneCounts = (d: Draft) => {
  let done = 0, total = 0;
  for (const b of d.blocks) for (const it of b.items) for (const s of it.sets) { total++; if (s.done) done++; }
  return { done, total };
};
export { library };
