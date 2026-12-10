import type { EquipmentInventory } from '../types';

// Until he confirms his dumbbells, the app prescribes bodyweight variations only.
export const DEFAULT_EQUIPMENT: EquipmentInventory = {
  confirmed: false,
  dumbbells_kg: [],
  has_step: false,
  has_bench: false,
  has_band: false,
  has_doorway_bar: false,
};

export function heaviestDumbbell(inv: EquipmentInventory): number | null {
  return inv.dumbbells_kg.length ? Math.max(...inv.dumbbells_kg) : null;
}

/** Next heavier dumbbell above `loadKg`, or null if none exists (then move up the ladder). */
export function nextDumbbellUp(inv: EquipmentInventory, loadKg: number): number | null {
  const heavier = inv.dumbbells_kg.filter((w) => w > loadKg).sort((a, b) => a - b);
  return heavier[0] ?? null;
}

/** Nearest owned dumbbell at or below a wanted load. Null if none or not confirmed. */
export function nearestDumbbellAtOrBelow(inv: EquipmentInventory, wantedKg: number): number | null {
  if (!inv.confirmed) return null;
  const lighter = inv.dumbbells_kg.filter((w) => w <= wantedKg).sort((a, b) => b - a);
  return lighter[0] ?? null;
}

export function canUseDumbbells(inv: EquipmentInventory): boolean {
  return inv.confirmed && inv.dumbbells_kg.length > 0;
}

/** Does the inventory cover a seed "needs" entry? Unknown needs count as not met. */
export function needMet(inv: EquipmentInventory, need: string): boolean {
  const n = need.toLowerCase();
  if (n.includes('optional')) return true;
  if (n.includes('step') || n.includes('plate')) return inv.has_step;
  if (n.includes('bench') || n.includes('couch') || n.includes('pillows')) return inv.has_bench;
  if (n.includes('band')) return inv.has_band;
  return false;
}
