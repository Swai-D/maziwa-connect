/** Plans a shop can be on. Kept in its own file with no server-only imports so screens can use it. */
export const PLANS = ["standard", "premium"] as const;
export type Plan = (typeof PLANS)[number];
export const isPlan = (v: unknown): v is Plan => typeof v === "string" && (PLANS as readonly string[]).includes(v);
