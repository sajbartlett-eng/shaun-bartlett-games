import { byId } from '../data/library';
import type { Muscle, SessionLog, SorenessLog } from '../types';
import { getMeta, putMeta } from '../storage/db';
import type { App } from './state';

const HOUR = 3_600_000;

export interface SorenessAsk { session: SessionLog; muscles: Muscle[] }

/** The most recent session 8 to 60 hours ago that has not been asked about yet. */
export async function pendingSoreness(app: App, now = new Date()): Promise<SorenessAsk | null> {
  const sessions = app.logs.filter((l): l is SessionLog => l.kind === 'session')
    .filter((s) => { const h = (now.getTime() - new Date(s.created_at).getTime()) / HOUR; return h >= 8 && h <= 60; })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const asked = new Set(app.logs.filter((l): l is SorenessLog => l.kind === 'soreness').map((l) => l.session_id));
  for (const s of sessions) {
    if (asked.has(s.id) || (await getMeta(app.db, `soreness_skip:${s.id}`))) continue;
    const counts = new Map<Muscle, number>();
    for (const set of s.sets) {
      const ex = byId.get(set.exercise_id);
      if (!set.done || !ex || ex.type !== 'strength') continue;
      for (const m of ex.primary) counts.set(m, (counts.get(m) ?? 0) + 1);
    }
    const muscles = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([m]) => m);
    if (muscles.length) return { session: s, muscles };
  }
  return null;
}

export const skipSoreness = (app: App, sessionId: string) => putMeta(app.db, `soreness_skip:${sessionId}`, '1');
