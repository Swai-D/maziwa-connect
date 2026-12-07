import { db } from "@/lib/db";

/**
 * Failed-attempt limiter shared by every server instance, kept in the database so a restart or a second instance does not reset it.
 * Counting failures (not requests) keeps honest users unaffected. Anything that cannot be checked is refused (fail closed),
 * but it is reported as `unavailable` so callers can tell the visitor the truth instead of "too many attempts".
 */
export type Policy = { max: number; windowMs: number };
const MIN15 = 15 * 60 * 1000;

export const POLICIES = {
  /** Wrong passwords for one account, from anywhere: stops guessing even when the attacker changes address. */
  loginAccount: { max: 8, windowMs: MIN15 },
  /** Wrong passwords from one address, across all accounts: stops one machine trying many accounts. */
  loginIp: { max: 30, windowMs: MIN15 },
  trackIp: { max: 20, windowMs: MIN15 },
  trackOrder: { max: 5, windowMs: MIN15 },
  verifyIp: { max: 20, windowMs: MIN15 },
  bankIp: { max: 5, windowMs: MIN15 },
  /** Wrong current passwords on the change-password page, per person. */
  passwordChange: { max: 5, windowMs: MIN15 },
  /** Wrong two-step codes for one person. */
  mfaUser: { max: 5, windowMs: MIN15 },
} as const satisfies Record<string, Policy>;

/** When the address is unknown every visitor shares one bucket, so that bucket is ten times wider. */
export function forIp(policy: Policy, ip: string): Policy {
  return ip === "unknown" ? { ...policy, max: policy.max * 10 } : policy;
}

export type Store = {
  /** Failures counted in the current window, 0 when there is none or it has ended. */
  count(key: string, now: number): Promise<number>;
  add(key: string, windowMs: number, now: number): Promise<void>;
  remove(key: string): Promise<void>;
};

export const memoryStore = (): Store => {
  const m = new Map<string, { count: number; resetAt: number }>();
  return {
    async count(key, now) {
      const b = m.get(key);
      return b && b.resetAt > now ? b.count : 0;
    },
    async add(key, windowMs, now) {
      const b = m.get(key);
      if (!b || b.resetAt <= now) m.set(key, { count: 1, resetAt: now + windowMs });
      else b.count += 1;
    },
    async remove(key) {
      m.delete(key);
    },
  };
};

export const dbStore: Store = {
  async count(key, now) {
    const row = (await db.rateLimit.findUnique({ where: { key }, select: { count: true, resetAt: true } })) as { count: number; resetAt: Date } | null;
    return row && row.resetAt.getTime() > now ? row.count : 0;
  },
  async add(key, windowMs, now) {
    const existing = (await db.rateLimit.findUnique({ where: { key }, select: { resetAt: true } })) as { resetAt: Date } | null;
    if (existing && existing.resetAt.getTime() > now) {
      try {
        await db.rateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
        return;
      } catch {
        /* the row ended or was removed a moment ago: start a new window below */
      }
    }
    const resetAt = new Date(now + windowMs);
    await db.rateLimit.upsert({ where: { key }, create: { key, count: 1, resetAt }, update: { count: 1, resetAt } });
    if (Math.random() < 0.02) await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date(now - 3_600_000) } } }); // tidy up now and then
  },
  async remove(key) {
    await db.rateLimit.deleteMany({ where: { key } });
  },
};

/** The outcome of one check. `unavailable` means the store could not be read, so the caller must still refuse (fail closed). */
export type LimitStatus = "ok" | "limited" | "unavailable";

/** The worst of several checks: a real limit outranks an unreadable store, which outranks ok. */
export function worstLimit(statuses: LimitStatus[]): LimitStatus {
  if (statuses.includes("limited")) return "limited";
  if (statuses.includes("unavailable")) return "unavailable";
  return "ok";
}

/** What the key has used up. If the check itself fails, answer `unavailable`: safer to refuse than to let it through. */
export async function checkLimit(key: string, policy: Policy, store: Store = dbStore, now = Date.now()): Promise<LimitStatus> {
  try {
    return (await store.count(key, now)) >= policy.max ? "limited" : "ok";
  } catch (e) {
    console.error("Rate limit check failed:", e);
    return "unavailable";
  }
}

export async function recordFailure(key: string, policy: Policy, store: Store = dbStore, now = Date.now()): Promise<void> {
  try {
    await store.add(key, policy.windowMs, now);
  } catch (e) {
    console.error("Rate limit record failed:", e);
  }
}

export async function clearFailures(key: string, store: Store = dbStore): Promise<void> {
  try {
    await store.remove(key);
  } catch (e) {
    console.error("Rate limit clear failed:", e);
  }
}
