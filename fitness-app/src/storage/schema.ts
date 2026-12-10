import type { ExportFile, MemoryItem } from '../types';

// Bump when the saved data shape changes, and add a migration below.
export const SCHEMA_VERSION = 2; // shape of the saved data
export const DB_VERSION = 1; // shape of the IndexedDB stores, separate so data migrations never need a store upgrade

type Migration = (data: ExportFile) => ExportFile;

// migrations[n] upgrades data from version n to n + 1.
// Migrations only ever add or reshape. They never drop logs or memory.
const migrations: Record<number, Migration> = {
  // 1 to 2: the single `settings` item becomes one item per setting, each keeping its old updated_at.
  1: (d) => {
    const memory = new Map(d.memory.map((m) => [m.key as string, m]));
    for (const m of d.memory) {
      if ((m.key as string) !== 'settings') continue;
      const old = m.value as unknown as Record<string, unknown>;
      const put = (key: string, value: unknown) => {
        const cur = memory.get(key);
        if (value === undefined || (cur && Date.parse(cur.updated_at) >= Date.parse(m.updated_at))) return;
        memory.set(key, { key, value, updated_at: m.updated_at } as unknown as MemoryItem);
      };
      for (const [f, v] of Object.entries(old)) {
        if (f === 'day_defaults') for (const [day, kind] of Object.entries(v as Record<string, unknown>)) put(`setting:day_default:${day}`, kind);
        else put(`setting:${f}`, v);
      }
      memory.delete('settings');
    }
    return { ...d, schema_version: 2, memory: [...memory.values()] };
  },
};

export function migrate(data: ExportFile): ExportFile {
  if (data.schema_version > SCHEMA_VERSION) {
    throw new Error('This data file is from a newer version of the app. Update the app first.');
  }
  let current = data;
  while (current.schema_version < SCHEMA_VERSION) {
    const step = migrations[current.schema_version];
    if (!step) throw new Error(`No migration from version ${current.schema_version}`);
    current = step(current);
  }
  return current;
}
