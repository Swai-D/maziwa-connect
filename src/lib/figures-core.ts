import { eatDay } from "@/lib/statements/core";

const DAY_MS = 86_400_000;

/** The last n East Africa dates ending today, oldest first. */
export function lastDays(n: number, now = new Date()): string[] {
  return Array.from({ length: n }, (_, i) => eatDay(new Date(now.getTime() - (n - 1 - i) * DAY_MS)));
}

/** Add litres into their day (in cents of a litre so decimals never drift). Rows outside the days are ignored. */
export function bucketLitres(rows: { createdAt: Date; litres: number }[], days: string[]): { day: string; litres: number }[] {
  const sums = new Map(days.map((d) => [d, 0]));
  for (const r of rows) {
    const d = eatDay(r.createdAt);
    if (sums.has(d)) sums.set(d, sums.get(d)! + Math.round(r.litres * 100));
  }
  return days.map((day) => ({ day, litres: (sums.get(day) ?? 0) / 100 }));
}
