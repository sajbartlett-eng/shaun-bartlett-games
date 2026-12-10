import { CONFIG } from '../config';
import { DAY } from './util';

export interface ReturnFactor { setFraction: number; loadFraction: number; extraRir: number; note: string | null }

/** Rules H. Never double up. After a gap, return lighter for one session or one week. */
export function returnFactor(lastSessionAt: Date | null, now: Date): ReturnFactor {
  const none = { setFraction: 1, loadFraction: 1, extraRir: 0, note: null };
  if (!lastSessionAt) return none;
  const days = (now.getTime() - lastSessionAt.getTime()) / DAY;
  const m = CONFIG.missed;
  if (days >= m.longReturnAfterDays)
    return { setFraction: m.longReturnSetFraction, loadFraction: m.longReturnLoadFraction, extraRir: m.longReturnExtraRir[0],
      note: 'It has been a couple of weeks, so this week eases back in with fewer sets and lighter loads.' };
  if (days >= m.returnAfterDays[0])
    return { setFraction: m.returnSetFraction, loadFraction: 1, extraRir: m.returnExtraRir,
      note: 'You have had a week or so off, so today is a little lighter. No making up for lost days.' };
  return none;
}
