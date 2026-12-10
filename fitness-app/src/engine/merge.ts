import type { ExportFile, LogRecord, MemoryItem } from '../types';

/**
 * Merge rule for phone and laptop (and for import).
 * Logs are append-only: union by id, so nothing is ever lost or doubled.
 * Learned memory: for each key the item with the newer `updated_at` wins. A tie keeps `a`.
 */
export function mergeData(a: ExportFile, b: ExportFile): ExportFile {
  const logs = new Map<string, LogRecord>();
  for (const l of [...a.logs, ...b.logs]) if (!logs.has(l.id)) logs.set(l.id, l);
  const memory = new Map<string, MemoryItem>();
  for (const m of [...a.memory, ...b.memory]) {
    const cur = memory.get(m.key);
    if (!cur || Date.parse(m.updated_at) > Date.parse(cur.updated_at)) memory.set(m.key, m);
  }
  return {
    schema_version: Math.max(a.schema_version, b.schema_version),
    exported_at: new Date().toISOString(),
    logs: [...logs.values()].sort((x, y) => x.created_at.localeCompare(y.created_at)),
    memory: [...memory.values()].sort((x, y) => x.key.localeCompare(y.key)),
  };
}

/** True when merging `incoming` into `base` would change nothing in `base`. */
export function addsNothing(base: ExportFile, incoming: ExportFile): boolean {
  const ids = new Set(base.logs.map((l) => l.id));
  if (incoming.logs.some((l) => !ids.has(l.id))) return false;
  const have = new Map(base.memory.map((m) => [m.key, Date.parse(m.updated_at)]));
  return !incoming.memory.some((m) => Date.parse(m.updated_at) > (have.get(m.key) ?? -Infinity));
}

/** Checks the shape of a file before it touches saved data. Throws a plain-words error. */
export function parseExport(raw: unknown): ExportFile {
  const bad = (why: string) => new Error(`This does not look like an app data file: ${why}.`);
  if (!raw || typeof raw !== 'object') throw bad('it is not a data object');
  const d = raw as Partial<ExportFile>;
  if (typeof d.schema_version !== 'number') throw bad('no version number');
  if (!Array.isArray(d.logs) || !Array.isArray(d.memory)) throw bad('logs or memory are missing');
  for (const l of d.logs) if (!l || typeof l.id !== 'string' || typeof l.created_at !== 'string' || typeof l.kind !== 'string') throw bad('a log entry is damaged');
  for (const m of d.memory) if (!m || typeof m.key !== 'string' || typeof m.updated_at !== 'string' || Number.isNaN(Date.parse(m.updated_at))) throw bad('a memory entry is damaged');
  return { schema_version: d.schema_version, exported_at: String(d.exported_at ?? ''), logs: d.logs, memory: d.memory };
}
