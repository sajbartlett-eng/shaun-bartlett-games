import { migrate, SCHEMA_VERSION } from '../storage/schema';
import { clearData, getAllMemory, getLogs, getMeta, getSnapshots, putLogIfNew, putMemoryIfNewer, putMeta, putSnapshot, type Snapshot } from '../storage/db';
import { mergeData, parseExport, readLearned } from '../engine';
import type { ExportFile } from '../types';
import type { App } from './state';

/** Everything worth keeping. No tokens, no device-only settings. */
export function exportAll(app: App): ExportFile {
  return { schema_version: SCHEMA_VERSION, exported_at: new Date().toISOString(), logs: [...app.logs], memory: [...app.memory.values()] };
}

export async function reloadApp(app: App): Promise<void> {
  app.logs = await getLogs(app.db);
  const items = await getAllMemory(app.db);
  app.memory = new Map(items.map((i) => [i.key, i]));
  app.learned = readLearned(items);
}

/** Merges a file into saved data using the merge rule. Returns how many items were new. */
export async function importMerge(app: App, file: ExportFile): Promise<{ logs: number; memory: number }> {
  const data = migrate(file);
  let logs = 0, memory = 0;
  for (const l of data.logs) if (await putLogIfNew(app.db, l)) logs++;
  for (const m of data.memory) if (await putMemoryIfNewer(app.db, m)) memory++;
  await putMeta(app.db, 'last_saved', new Date().toISOString());
  await reloadApp(app);
  return { logs, memory };
}

/** Reads a data file and brings an older one up to the current shape. */
export const parseText = (text: string): ExportFile => {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('That file is not readable. It should be a .json file exported from this app.'); }
  return migrate(parseExport(raw));
};

// ---------- daily snapshots, last 7 ----------
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Takes today's snapshot if there is none yet and there is something to protect. */
export async function dailySnapshot(app: App, now = new Date()): Promise<void> {
  if (!app.logs.length && !app.memory.size) return;
  const day = dayKey(now);
  if ((await getSnapshots(app.db)).some((s) => s.day === day)) return;
  await putSnapshot(app.db, { day, saved_at: now.toISOString(), json: JSON.stringify(exportAll(app)) });
}

export const listSnapshots = (app: App) => getSnapshots(app.db);

/** Replaces saved data with a snapshot. Takes a safety snapshot of the current state first. */
export async function restoreSnapshot(app: App, snap: Snapshot): Promise<void> {
  const file = migrate(parseText(snap.json));
  const keep = await getSnapshots(app.db);
  const connection = { repo: await getMeta(app.db, 'sync_repo'), token: await getMeta(app.db, 'sync_token') };
  await clearData(app.db);
  for (const s of keep) await putSnapshot(app.db, s);
  if (connection.repo) await putMeta(app.db, 'sync_repo', connection.repo);
  if (connection.token) await putMeta(app.db, 'sync_token', connection.token);
  await importMerge(app, file);
}

export async function resetEverything(app: App): Promise<void> {
  await clearData(app.db);
  await reloadApp(app);
}

export { mergeData };
