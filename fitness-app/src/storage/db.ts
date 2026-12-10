import { CONFIG } from '../config';
import { DB_VERSION, SCHEMA_VERSION } from './schema';
import type { LogRecord, MemoryItem, MemoryKey, MemoryValueMap } from '../types';

// IndexedDB layout (structure version = SCHEMA_VERSION):
//   logs      keyPath id, index by kind and created_at. Append-only.
//   memory    keyPath key. One row per learned item with updated_at.
//   snapshots keyPath day (YYYY-MM-DD). Daily local snapshot, last 7 kept.
//   meta      keyPath key. last_saved, last_synced and similar.
// The GitHub token lives in meta on this device only and is never exported.

const req = <T>(r: IDBRequest<T>) =>
  new Promise<T>((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

export function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(CONFIG.storage.dbName, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains('logs')) {
        const logs = db.createObjectStore('logs', { keyPath: 'id' });
        logs.createIndex('kind', 'kind');
        logs.createIndex('created_at', 'created_at');
      }
      if (!db.objectStoreNames.contains('memory')) db.createObjectStore('memory', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'day' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      // Future structure changes go here, keyed on event.oldVersion.
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  return (await navigator.storage.persisted()) || (await navigator.storage.persist());
}

async function touchLastSaved(db: IDBDatabase) {
  db.transaction('meta', 'readwrite').objectStore('meta').put({ key: 'last_saved', value: new Date().toISOString() });
}

export async function appendLog(db: IDBDatabase, record: LogRecord): Promise<void> {
  await req(db.transaction('logs', 'readwrite').objectStore('logs').add(record));
  await touchLastSaved(db);
}

export async function getLogs(db: IDBDatabase, kind?: LogRecord['kind']): Promise<LogRecord[]> {
  const store = db.transaction('logs').objectStore('logs');
  return req(kind ? store.index('kind').getAll(kind) : store.getAll());
}

export async function putMemory<K extends MemoryKey>(
  db: IDBDatabase, key: K, value: MemoryValueMap[K],
): Promise<void> {
  const item: MemoryItem<K> = { key, value, updated_at: new Date().toISOString() };
  await req(db.transaction('memory', 'readwrite').objectStore('memory').put(item));
  await touchLastSaved(db);
}

export async function getMemory<K extends MemoryKey>(
  db: IDBDatabase, key: K,
): Promise<MemoryValueMap[K] | undefined> {
  const item = (await req(db.transaction('memory').objectStore('memory').get(key))) as MemoryItem<K> | undefined;
  return item?.value;
}

export async function getMeta(db: IDBDatabase, key: string): Promise<string | undefined> {
  const row = (await req(db.transaction('meta').objectStore('meta').get(key))) as { value: string } | undefined;
  return row?.value;
}

export async function getAllMemory(db: IDBDatabase): Promise<MemoryItem[]> {
  return req(db.transaction('memory').objectStore('memory').getAll());
}

export async function putMeta(db: IDBDatabase, key: string, value: string): Promise<void> {
  await req(db.transaction('meta', 'readwrite').objectStore('meta').put({ key, value }));
}

// ---------- Backup, import and snapshots ----------

/** Adds a log only if its id is new. Used by import and sync. */
export async function putLogIfNew(db: IDBDatabase, record: LogRecord): Promise<boolean> {
  const store = db.transaction('logs', 'readwrite').objectStore('logs');
  if (await req(store.getKey(record.id))) return false;
  await req(store.add(record));
  return true;
}

/** Writes a memory item keeping its own updated_at, only if it is newer than what is saved. */
export async function putMemoryIfNewer(db: IDBDatabase, item: MemoryItem): Promise<boolean> {
  const store = db.transaction('memory', 'readwrite').objectStore('memory');
  const cur = (await req(store.get(item.key))) as MemoryItem | undefined;
  if (cur && Date.parse(cur.updated_at) >= Date.parse(item.updated_at)) return false;
  await req(store.put(item));
  return true;
}

export async function clearData(db: IDBDatabase): Promise<void> {
  for (const s of ['logs', 'memory', 'snapshots'] as const) await req(db.transaction(s, 'readwrite').objectStore(s).clear());
  await req(db.transaction('meta', 'readwrite').objectStore('meta').clear());
  await putMeta(db, 'data_version', String(SCHEMA_VERSION));
}

export async function deleteMemory(db: IDBDatabase, key: string): Promise<void> {
  await req(db.transaction('memory', 'readwrite').objectStore('memory').delete(key));
}

export interface Snapshot { day: string; saved_at: string; json: string }

export async function putSnapshot(db: IDBDatabase, snap: Snapshot): Promise<void> {
  await req(db.transaction('snapshots', 'readwrite').objectStore('snapshots').put(snap));
  const all = (await req(db.transaction('snapshots').objectStore('snapshots').getAll())) as Snapshot[];
  const old = all.sort((a, b) => b.day.localeCompare(a.day)).slice(CONFIG.storage.snapshotsKept);
  for (const o of old) await req(db.transaction('snapshots', 'readwrite').objectStore('snapshots').delete(o.day));
}

export async function getSnapshots(db: IDBDatabase): Promise<Snapshot[]> {
  const all = (await req(db.transaction('snapshots').objectStore('snapshots').getAll())) as Snapshot[];
  return all.sort((a, b) => b.day.localeCompare(a.day));
}
