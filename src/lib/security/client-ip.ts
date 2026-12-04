import { isIP } from "node:net";

/**
 * The visitor's address, taken only from a header the platform in front of the app sets.
 *
 * `X-Forwarded-For` is a list: every proxy appends the address it saw, so the left-hand entries can be written by the
 * visitor. We trust only the entries added by our own proxies, counted from the right. TRUSTED_PROXY_HOPS says how many
 * proxies sit in front of the app (default 1: the hosting platform's edge). Set it to 0 to ignore the header completely.
 * Anything that does not look like an IP address becomes "unknown".
 */
export function clientIp(headers: { get(name: string): string | null }, env: Record<string, string | undefined> = process.env): string {
  const hops = Math.max(0, Math.floor(Number(env.TRUSTED_PROXY_HOPS ?? "1")));
  if (!Number.isFinite(hops) || hops === 0) return "unknown";
  const list = (headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (list.length < hops) return "unknown";
  const ip = list[list.length - hops];
  return ip.length <= 45 && isIP(ip) ? ip : "unknown";
}
