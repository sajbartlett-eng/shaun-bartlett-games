import { CONFIG } from '../config';
import type { ScheduledGame } from '../types';
import { HOUR } from './util';

export interface BasketballConstraints {
  active: boolean;
  heavyLowerAllowed: boolean; // 0 to 2 RIR or eccentric-heavy leg work
  lowerRirMin: number; // minimum RIR for compound leg work
  upperOnlyToday: boolean; // game within 48 h: upper body, core, ankle, mobility
  intervalsAllowed: boolean;
  plyoAllowed: boolean;
  powerNeedsFresh: boolean;
  notes: string[];
}

const noteDate = (g: ScheduledGame) => new Date(`${g.date}T12:00:00`);

/**
 * Rules G. `sessionsThisWeek` counts games and practices already played or scheduled this week.
 * `lastGameAt` is the most recent logged game, for the after-game window.
 */
export function basketballConstraints(
  on: boolean, schedule: ScheduledGame[], now: Date, sessionsThisWeek: number, lastGameAt: Date | null,
): BasketballConstraints {
  const open: BasketballConstraints = {
    active: false, heavyLowerAllowed: true, lowerRirMin: 0, upperOnlyToday: false,
    intervalsAllowed: true, plyoAllowed: true, powerNeedsFresh: false, notes: [],
  };
  if (!on) return open;
  const c = CONFIG.basketball;
  const out: BasketballConstraints = { ...open, active: true, lowerRirMin: c.lowerBodyRirOnSwitch[0], notes: [] };

  const upcoming = schedule
    .filter((g) => g.type !== 'shooting')
    .map(noteDate)
    .filter((d) => d.getTime() >= now.getTime() - 6 * HOUR && d.getTime() - now.getTime() <= c.heavyLowerBlockHoursBeforeGame * HOUR);
  if (upcoming.length) {
    out.heavyLowerAllowed = false;
    out.upperOnlyToday = true;
    out.notes.push('A game or practice is within 48 hours, so today is upper body, core, ankle and mobility.');
  }
  if (lastGameAt && (now.getTime() - lastGameAt.getTime()) / HOUR < c.heavyLowerAfterGameHours[0]) {
    out.heavyLowerAllowed = false;
    out.notes.push('Legs are fresh off a game, so no hard leg work for now.');
  }
  if (sessionsThisWeek >= 2) {
    out.intervalsAllowed = false;
    out.plyoAllowed = false;
    out.notes.push('Two basketball sessions this week already cover the intervals and jumping.');
  }
  out.powerNeedsFresh = true;
  return out;
}
