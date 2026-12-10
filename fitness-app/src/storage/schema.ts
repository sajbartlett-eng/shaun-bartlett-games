import type { ExportFile } from '../types';

// Bump when the saved data shape changes, and add a migration below.
export const SCHEMA_VERSION = 1;

type Migration = (data: ExportFile) => ExportFile;

// migrations[n] upgrades data from version n to n + 1.
// Migrations only ever add or reshape. They never drop logs or memory.
const migrations: Record<number, Migration> = {
  // 1: (d) => ({ ...d, schema_version: 2 }),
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
