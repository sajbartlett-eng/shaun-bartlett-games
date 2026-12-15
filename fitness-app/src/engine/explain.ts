import { CONFIG } from '../config';
import type { Exercise, ExerciseLibrary, Muscle } from '../types';
import type { Plan } from './planner';
import type { PlanItem } from './prescribe';
import type { TrainingState } from './tracking';
import { weekday } from './util';

/**
 * Plain-words explanation of a plan: where the minutes go, what each exercise is for,
 * where the week stands after today, and what to do about any gap.
 * Pure: reads the plan and the training state, changes nothing.
 */

export const REGIONS: { key: string; name: string; muscles: Muscle[] }[] = [
  { key: 'legs', name: 'Legs', muscles: ['quads', 'glutes', 'hamstrings', 'calves', 'adductors'] },
  { key: 'push', name: 'Pushing', muscles: ['chest', 'front_delts', 'side_delts', 'triceps'] },
  { key: 'pull', name: 'Pulling', muscles: ['upper_back_lats', 'rear_delts', 'biceps'] },
  { key: 'core', name: 'Core', muscles: ['trunk'] },
];

export type CoverWord = 'well covered' | 'okay' | 'behind';
export const regionSets = (sets: Partial<Record<Muscle, number>>, muscles: Muscle[]) =>
  muscles.reduce((a, m) => a + (sets[m] ?? 0), 0) / muscles.length;
export const coverWord = (avg: number): CoverWord =>
  avg >= CONFIG.dose.weeklySetsTarget * 0.8 ? 'well covered' : avg >= CONFIG.dose.minSets ? 'okay' : 'behind';

export interface SplitPart { key: 'ankle' | 'strength' | 'power' | 'mobility' | 'cardio'; label: string; min: number; pct: number }
export interface RegionLine { name: string; before: number; after: number; word: CoverWord; today: boolean }
export interface PlanExplanation {
  headline: string; // one sentence: is today enough
  split: SplitPart[];
  ankle: string | null; // why the ankle block is there and why it is the size it is
  week: RegionLine[];
  cardio: { before: number; today: number; target: number; expected: number };
  advice: string[]; // concrete things to do, most useful first
  how: string[]; // how the app chose, for the details expander
}

const LABEL: Record<SplitPart['key'], string> = {
  ankle: 'Ankle rehab', strength: 'Strength', power: 'Jumping', mobility: 'Mobility', cardio: 'Cardio',
};

const ANKLE_WHY: Record<string, string> = {
  ankle_mob: 'Gets your ankle bending fully again, which you need for squats and landings.',
  eversion: 'Strengthens the muscles on the outside of the ankle that stop it rolling.',
  calf: 'Rebuilds calf strength, which takes most of the load when you jump and land.',
  calf_bent: 'Works the deeper calf muscle that protects the ankle when you land with bent knees.',
  balance: 'Retrains the quick balance reactions a sprain switches off. This is the best protection against another sprain.',
  hop: 'Gets the ankle used to landing again, step by step, before basketball.',
};

const regionOf = (m: Muscle) => REGIONS.find((r) => r.muscles.includes(m));

function partOf(it: PlanItem): SplitPart['key'] {
  if (it.kind === 'ankle') return 'ankle';
  if (it.kind === 'cardio') return 'cardio';
  if (it.kind === 'power') return 'power';
  if (it.kind === 'mobility') return 'mobility';
  return 'strength';
}

/** One plain sentence per exercise: what it is doing for him today. */
export function itemWhy(it: PlanItem, ex: Exercise | undefined, state: TrainingState, stage: number): string {
  const target = CONFIG.dose.weeklySetsTarget;
  const w = CONFIG.weekly;
  switch (it.kind) {
    case 'ankle':
      return `Ankle rehab (stage ${stage} of 4). ${ANKLE_WHY[ex?.ladder ?? ''] ?? 'Part of getting the ankle back to full strength.'}`;
    case 'cardio': {
      const done = Math.round(state.modEquivThisWeek);
      return `Heart and lungs: ${done} of ${w.mvpaTargetMin} movement minutes so far this week. This is the biggest single lever on long-term health.`;
    }
    case 'power':
      return `Jumping keeps you springy and quick, the part of being athletic that fades first. ${state.jumpContacts7d} jumps in the last 7 days.`;
    case 'mobility':
      return `Keeps hips and back moving freely. Done ${state.mobilityThisWeek} time${state.mobilityThisWeek === 1 ? '' : 's'} this week, aim for ${CONFIG.scorecard.mobilityPerWeekMin}.`;
    default: {
      if (!ex) return 'Strength work.';
      // Lead with the body area this exercise helps most that is furthest behind
      const prime = ex.primary.map((m) => ({ m, r: regionOf(m) })).filter((x) => x.r);
      const best = prime
        .map((x) => ({ ...x, done: regionSets(state.setsDone7d, x.r!.muscles) }))
        .sort((a, b) => a.done - b.done)[0];
      if (!best) return 'Strength for the muscles that hold your joints steady.';
      const word = coverWord(best.done);
      const done = Math.round(best.done * 10) / 10;
      const lead = word === 'behind' ? `${best.r!.name} is behind` : word === 'okay' ? `${best.r!.name} needs a bit more` : `Keeps ${best.r!.name.toLowerCase()} topped up`;
      return `${lead}: about ${done} of ${target} hard sets in the last 7 days.`;
    }
  }
}

const joinWords = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '');

/** historyDays: days since his first log, so a brand new user is not told he is failing. */
export function explainPlan(plan: Plan, state: TrainingState, _lib: ExerciseLibrary, stage: number, rehab: boolean, historyDays = 99): PlanExplanation {
  const items = plan.blocks.flatMap((b) => b.items);
  const total = Math.max(1, items.reduce((a, i) => a + i.est_min, 0));

  // Where the minutes go
  const mins: Partial<Record<SplitPart['key'], number>> = {};
  for (const it of items) mins[partOf(it)] = (mins[partOf(it)] ?? 0) + it.est_min;
  const split = (Object.keys(LABEL) as SplitPart['key'][])
    .filter((k) => (mins[k] ?? 0) > 0)
    .map((k) => ({ key: k, label: LABEL[k], min: Math.round(mins[k]!), pct: Math.round((mins[k]! / total) * 100) }));

  // The week, before and after today
  const after: Partial<Record<Muscle, number>> = { ...state.setsDone7d };
  for (const [m, v] of Object.entries(plan.pending_sets)) after[m as Muscle] = (after[m as Muscle] ?? 0) + (v ?? 0);
  const week: RegionLine[] = REGIONS.map((r) => {
    const b = regionSets(state.setsDone7d, r.muscles);
    const a = regionSets(after, r.muscles);
    return { name: r.name, before: Math.round(b * 10) / 10, after: Math.round(a * 10) / 10, word: coverWord(a), today: a - b >= 0.5 };
  });

  const w = CONFIG.weekly;
  const day = weekday(state.now);
  const cardioToday = items.filter((i) => i.kind === 'cardio')
    .reduce((a, i) => a + (i.minutes ?? 0) * (i.sets || 1) * (i.effort >= w.vigorousEffortMin ? w.vigorousMinuteWeight : 1), 0);
  const cardio = {
    before: Math.round(state.modEquivThisWeek), today: Math.round(cardioToday), target: w.mvpaTargetMin,
    expected: Math.round(w.mvpaTargetMin * Math.min(1, day / 7)),
  };

  // Ankle: why it is here and why it is this size
  const ankleMin = mins.ankle ?? 0;
  let ankle: string | null = null;
  if (ankleMin > 0) {
    const share = Math.round((ankleMin / total) * 100);
    ankle = rehab
      ? `Ankle work is about ${Math.round(ankleMin)} of ${Math.round(total)} minutes (${share}%). Your ankle is at stage ${stage} of 4, and your plan calls for a short ankle block every day until it is cleared. It is kept small on purpose: the other ${100 - share}% still trains the rest of you. Once the ankle is cleared it drops to 2 or 3 times a week.`
      : `Ankle work is about ${Math.round(ankleMin)} of ${Math.round(total)} minutes (${share}%). Your ankle is cleared, so this is upkeep, 2 or 3 times a week, to stop another sprain.`;
  }

  // Advice: concrete, most useful first
  const advice: string[] = [];
  const daysLeft = 7 - day; // days after today in this Monday to Sunday week
  const stillBehind = week.filter((r) => r.word === 'behind');
  const shortSession = plan.minutes_requested < 30;
  if (ankleMin > 0 && shortSession && ankleMin / total >= 0.3 && plan.format === 'block') {
    advice.push(`On a ${plan.minutes_requested} minute day the ankle block takes a big share. Do it on its own at another time (it is only ${Math.round(ankleMin)} minutes, and fine in work clothes), or pick Spread through the day so it becomes one short bout.`);
  }
  const newUser = historyDays < 7;
  if (newUser && stillBehind.length) {
    advice.push('You are just starting, so every area reads as behind until you have a week of logs. That is expected, not a problem. Follow the plan each day and this list sorts itself out.');
  } else if (stillBehind.length) {
    const names = stillBehind.map((r) => r.name.toLowerCase());
    // Hard sets still needed to reach "well covered", turned into minutes (one set plus rest is about 2 minutes)
    const sets = Math.ceil(stillBehind.reduce((a, r) => a + Math.max(0, CONFIG.dose.weeklySetsTarget * 0.8 - r.after), 0));
    const minutes = Math.ceil((sets * 2) / 5) * 5;
    const sessions = Math.max(1, Math.ceil(minutes / 25));
    advice.push(daysLeft >= 2
      ? `After today, ${joinWords(names)} ${names.length > 1 ? 'are' : 'is'} still short for the week: about ${sets} hard sets, roughly ${minutes} minutes of strength. ${sessions === 1 ? 'One 30 minute session' : `${sessions} sessions of about 30 minutes`} in the next ${daysLeft} days covers it. The app puts these areas first.`
      : `${joinWords(names).replace(/^./, (c) => c.toUpperCase())} will finish this week short, and there is little week left. Take the full time you can today or tomorrow. One short week does not undo progress; two in a row starts to.`);
  }
  const cardioAfter = cardio.before + cardio.today;
  if (cardioAfter < cardio.expected * 0.7) {
    advice.push(`Cardio is behind: about ${cardioAfter} of the ${cardio.expected} minutes you would want by now. The easiest fix is a brisk 10 to 20 minute walk on other days. It all counts.`);
  }
  if (state.strengthDaysThisWeek < w.strengthDaysMin && day >= w.strengthPriorityFromWeekday && !items.some((i) => i.kind === 'strength')) {
    advice.push('You have had fewer than 2 strength days this week. Add strength when you can, even 20 minutes.');
  }

  // Headline: is today enough?
  const trained = week.filter((r) => r.today).map((r) => r.name.toLowerCase());
  let headline: string;
  if (plan.mode === 'minimum') headline = 'Today is a recovery day on purpose. Moving gently today helps more than forcing a hard session.';
  else if (plan.mode === 'deload') headline = 'This is an easy week on purpose. Your body builds fitness while it recovers, and you come back stronger.';
  else if (!stillBehind.length && cardioAfter >= cardio.expected * 0.7) headline = 'Yes, this is enough. With today, every area is on track for the week.';
  else if (newUser) headline = `A good start. Today covers ${trained.length ? joinWords(trained) : 'your ankle and fitness'}, and the plan rotates through everything over the week.`;
  else if (trained.length) headline = `Today moves ${joinWords(trained)} forward. The week still has gaps, and the advice below says how to close them.`;
  else headline = 'Today is mostly about the ankle and fitness. The rest of the week needs more strength, and the advice below says how much.';

  const how = [
    `Weekly targets come from your training rules: about ${CONFIG.dose.weeklySetsTarget} hard sets for each body area and ${w.mvpaTargetMin} movement minutes a week (hard minutes count double).`,
    'The app counts what you logged in the last 7 days, then picks exercises for the areas that are furthest behind and already recovered.',
    'Weights and reps come from your own past sets. Recovery times, effort ratings and progress speed are adjusted from your logs, so the plan gets more personal as you use it.',
    rehab ? 'Ankle exercises only appear once your ankle stage allows them, and they move up a stage as you pass the checks.' : 'Your ankle is cleared, so all exercises are open to you.',
  ];

  return { headline, split, ankle, week, cardio, advice, how };
}
