export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

/** Monday = 1 ... Sunday = 7 */
export const weekday = (d: Date): number => (d.getDay() === 0 ? 7 : d.getDay());

export function startOfWeek(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - (weekday(d) - 1));
  return x;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export function sd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}
export const hoursBetween = (later: Date, earlier: Date) => (later.getTime() - earlier.getTime()) / HOUR;
export const round1 = (n: number) => Math.round(n * 10) / 10;
