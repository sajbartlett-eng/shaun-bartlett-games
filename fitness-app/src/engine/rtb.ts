import { CONFIG } from '../config';
import type { AnkleStage } from '../types';
import { DAY, clamp } from './util';

export interface RtbWeek {
  week: 1 | 2 | 3 | 4;
  minStage: AnkleStage; // ankle stage needed to run this week
  aerobic: string;
  contacts: [number, number]; // ground contacts for the week
  jumps: string;
  court: string;
  strength: string;
}

// Rules F, one month return-to-basketball outline. Gated by ankle stage, not by the calendar.
export const RTB_WEEKS: RtbWeek[] = [
  { week: 1, minStage: 2, aerobic: 'Easy bike or walk, 3 to 4 sessions of 30 to 45 minutes. One 4x4 on the bike.', contacts: [0, 40],
    jumps: 'Low-level only: pogo and double-leg jumps in place. Only once you have passed the stage 2 gates.', court: 'Ball handling and stationary shooting.', strength: '2 to 3 full-body sessions. Ankle work every day.' },
  { week: 2, minStage: 3, aerobic: 'Easy cardio 3 times. One 4x4 or 30/30 on the bike, or running if pain-free.', contacts: [60, 100],
    jumps: 'Add single-leg and forward hops.', court: 'Form shooting with movement. Light side-to-side work.', strength: '2 to 3 sessions. Add power work (jump squats, medicine ball if at the gym).' },
  { week: 3, minStage: 3, aerobic: '30/30 running intervals. Court shuttles, 6 to 10 lengths.', contacts: [80, 120],
    jumps: 'Add side-to-side hops and bounding.', court: 'Change of direction drills and controlled 1-on-1. Cuts only once you reach stage 4.', strength: '2 sessions, hold the weights where they are.' },
  { week: 4, minStage: 4, aerobic: 'Basketball-style intervals: 6 to 8 rounds of 2 to 3 minutes, 1 minute rest.', contacts: [100, 140],
    jumps: 'Reactive and multi-direction jumping.', court: 'Full-speed drills. Scrimmage once the stage 4 gates are met.', strength: '2 sessions. Heavy legs no later than 48 hours before the first game.' },
];

export interface RtbStatus {
  state: 'off' | 'blocked' | 'active' | 'finished';
  calendarWeek: number;
  week: RtbWeek | null;
  heldBack: boolean;
  message: string;
}

/** Calendar week since he started, held back to the highest week his ankle stage allows. */
export function rtbStatus(prog: { start: string; active: boolean } | null | undefined, now: Date, stage: AnkleStage): RtbStatus {
  if (!prog?.active) return { state: 'off', calendarWeek: 0, week: null, heldBack: false, message: 'Not started.' };
  const cal = Math.floor((now.getTime() - new Date(prog.start).getTime()) / (7 * DAY)) + 1;
  const allowed = RTB_WEEKS.filter((w) => w.minStage <= stage).length;
  if (allowed === 0)
    return { state: 'blocked', calendarWeek: cal, week: null, heldBack: true, message: 'Week 1 needs ankle stage 2. Keep working through the ankle stages first.' };
  if (cal > 4 && allowed === 4)
    return { state: 'finished', calendarWeek: cal, week: RTB_WEEKS[3]!, heldBack: false,
      message: 'Four weeks done. A full return needs every check passed: pain, ankle strength and movement, confidence, balance, and match-style performance.' };
  const effective = Math.min(Math.max(cal, 1), allowed, 4);
  const week = RTB_WEEKS[effective - 1]!;
  const held = cal > effective;
  return { state: 'active', calendarWeek: cal, week, heldBack: held,
    message: held ? `You are on calendar week ${Math.min(cal, 4)}, but your ankle is at stage ${stage}. Stay on week ${effective} until the next stage gates are met.` : `Week ${effective} of 4.` };
}

/**
 * Next session's jump contacts: up 10 to 20 percent only if there was no extra pain or swelling
 * the next morning, otherwise hold. Stays inside the week's range.
 */
export function nextJumpTarget(lastContacts: number, noFlareUp: boolean, range: [number, number]): number {
  const step = (CONFIG.ankle.jumpContactProgressionPct[0] + CONFIG.ankle.jumpContactProgressionPct[1]) / 200;
  const base = lastContacts <= 0 ? Math.max(10, range[0] / 2) : lastContacts;
  return Math.round(clamp(noFlareUp ? base * (1 + step) : base, 0, range[1]));
}
