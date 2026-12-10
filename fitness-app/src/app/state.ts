import { openDb, appendLog, putMemory, putMemoryIfNewer, deleteMemory, getAllMemory, getLogs, getMeta, putMeta, requestPersistentStorage } from '../storage/db';
import { migrate, SCHEMA_VERSION } from '../storage/schema';
import type { DayKind, LogRecord, MemoryItem, MemoryKey, MemoryValueMap, Settings } from '../types';
import { readLearned, type Learned } from '../engine';

export interface App {
  db: IDBDatabase;
  logs: LogRecord[];
  memory: Map<string, MemoryItem>;
  learned: Learned;
  persistent: boolean;
}

export const uid = () => crypto.randomUUID();

/** Brings saved data up to the current shape. Runs once per version and never drops anything. */
async function upgradeStoredData(db: IDBDatabase): Promise<void> {
  const have = Number((await getMeta(db, 'data_version')) ?? 0);
  if (have >= SCHEMA_VERSION) return;
  const items = await getAllMemory(db);
  if (items.length) {
    const up = migrate({ schema_version: have || 1, exported_at: '', logs: [], memory: items });
    for (const m of up.memory) await putMemoryIfNewer(db, m);
    for (const m of items) if (!up.memory.some((x) => x.key === m.key)) await deleteMemory(db, m.key);
  }
  await putMeta(db, 'data_version', String(SCHEMA_VERSION));
}

export async function loadApp(): Promise<App> {
  const db = await openDb();
  await upgradeStoredData(db);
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

export type SettingsPatch = Partial<Omit<Settings, 'day_defaults'>> & { day_defaults?: Partial<Record<number, DayKind>> };

/** Saves only the settings that actually changed, each as its own item. */
export async function updateSettings(app: App, patch: SettingsPatch): Promise<void> {
  const cur = app.learned.settings as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'day_defaults') {
      for (const [d, kind] of Object.entries(v as Record<string, DayKind>)) {
        if (app.learned.settings.day_defaults[Number(d)] !== kind) await remember(app, `setting:day_default:${d}` as MemoryKey, kind as never);
      }
    } else if (v !== undefined && JSON.stringify(cur[k]) !== JSON.stringify(v)) await remember(app, `setting:${k}` as MemoryKey, v as never);
  }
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
  swapped?: string[]; // exercises he swapped out today
}

export const todayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export async function loadPrefs(app: App, now = new Date()): Promise<TodayPrefs> {
  const raw = await getMeta(app.db, 'today_prefs');
  const dayDefault = app.learned.settings.day_defaults[now.getDay() === 0 ? 7 : now.getDay()] ?? 'home';
  const fresh: TodayPrefs = { date: todayKey(now), context: dayDefault, minutes: 30, format: 'block', heat: 'low' };
  if (!raw) return fresh;
  const saved = JSON.parse(raw) as TodayPrefs;
  if (saved.date === todayKey(now)) return saved;
  return { ...saved, date: todayKey(now), heat: 'low', context: dayDefault, swapped: [] };
}

export const savePrefs = (app: App, p: TodayPrefs) => putMeta(app.db, 'today_prefs', JSON.stringify(p));
