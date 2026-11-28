/** Tiny in-memory login throttle (per process). Good enough for the demo; replace with a
 *  shared store (Redis/Postgres) before running more than one server instance. */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export const MAX_ATTEMPTS = 5;
export const WINDOW_MS = 15 * 60 * 1000;

export function isLimited(key: string, now = Date.now()): boolean {
  const b = buckets.get(key);
  if (!b) return false;
  if (b.resetAt <= now) {
    buckets.delete(key);
    return false;
  }
  return b.count >= MAX_ATTEMPTS;
}

export function recordFailure(key: string, now = Date.now()): void {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    b.count += 1;
  }
}

export function clearFailures(key: string): void {
  buckets.delete(key);
}
