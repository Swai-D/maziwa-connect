/** Pure rules for plan limits. A null limit means unlimited. A shop's own override, when set, replaces the plan's limit. */
export type Limits = { users: number | null; farmers: number | null };
export type Kind = keyof Limits;

export function effectiveLimits(plan: { maxUsers: number | null; maxFarmers: number | null } | null, override: { limitUsers: number | null; limitFarmers: number | null }): Limits {
  return {
    users: override.limitUsers ?? plan?.maxUsers ?? null,
    farmers: override.limitFarmers ?? plan?.maxFarmers ?? null,
  };
}

/** May one more be added? */
export const hasRoom = (limit: number | null, current: number) => limit === null || current < limit;

/** Whole number from a form field, or null when empty. "bad" for anything else. */
export function parseLimit(v: unknown, max = 10_000_000): number | null | "bad" {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : "bad";
}
