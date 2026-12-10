import { openDb, appendLog, putMemory, getAllMemory, getLogs, getMeta, putMeta, requestPersistentStorage } from '../storage/db';
import type { LogRecord, MemoryItem, MemoryKey, MemoryValueMap } from '../types';
import { readLearned, type Learned } from '../engine';

export interface App {
  db: IDBDatabase;
  logs: LogRecord[];
  memory: Map<string, MemoryItem>;
  learned: Learned;
  persistent: boolean;
}

export const uid = () => crypto.randomUUID();

export async function loadApp(): Promise<App> {
  const db = await openDb();
  const persistent = await requestPersistentStorage();
  const logs = await getLogs(db);
  const items = await getAllMemory(db);
  return { db, logs, persistent, memory: new Map(items.map((i) => [i.key, i])), learned: readLearned(items) };
}

/** Save a learned item right away. No save button anywhere. */
export async function remember<K extends MemoryKey>(app: App, key: K, value: MemoryValueMap[K]): Promise<void> {
  await putMemory(app.db, key, value);
  app.memory.set(key, { key, value, updated_at: new Date().toISOString() } as MemoryItem);
  app.learned = readLearned([...app.memory.values()]);
}

export async function addLog(app: App, rec: LogRecord): Promise<void> {
  await appendLog(app.db, rec);
  app.logs.push(rec);
}

// Today screen choices, saved so a reload keeps them. Heat resets each day.
export interface TodayPrefs {
  date: string;
  context: 'home' | 'office' | 'gym';
  minutes: number;
  format: 'block' | 'spread';
  heat: 'low' | 'moderate' | 'high' | 'extreme';
}

export const todayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export async function loadPrefs(app: App, now = new Date()): Promise<TodayPrefs> {
  const raw = await getMeta(app.db, 'today_prefs');
  const dayDefault = app.learned.settings.day_defaults[now.getDay() === 0 ? 7 : now.getDay()] ?? 'home';
  const fresh: TodayPrefs = { date: todayKey(now), context: dayDefault, minutes: 30, format: 'block', heat: 'low' };
  if (!raw) return fresh;
  const saved = JSON.parse(raw) as TodayPrefs;
  if (saved.date === todayKey(now)) return saved;
  return { ...saved, date: todayKey(now), heat: 'low', context: dayDefault };
}

export const savePrefs = (app: App, p: TodayPrefs) => putMeta(app.db, 'today_prefs', JSON.stringify(p));
