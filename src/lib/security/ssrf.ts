import { BlockList, isIP } from "node:net";
import { lookup } from "node:dns/promises";

/**
 * Keeps server-side requests (bank webhooks) away from internal networks. An address is "public" only if it is outside every
 * private, loopback, link-local, shared, documentation, multicast and reserved range. IPv4 addresses written inside IPv6
 * (::ffff:10.0.0.1) are judged by their IPv4 rules.
 */
const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24],
  ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["100::", 64], ["2001::", 32], ["2001:db8::", 32], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const) blocked.addSubnet(net, bits, "ipv6");

export function isPublicIp(ip: string): boolean {
  const family = isIP(ip);
  if (!family) return false;
  return !blocked.check(ip, family === 4 ? "ipv4" : "ipv6");
}

/** Names that point inside a network by convention, whatever DNS says. */
export function hostLooksInternal(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (isIP(h.replace(/^\[|\]$/g, ""))) return !isPublicIp(h.replace(/^\[|\]$/g, ""));
  if (!h.includes(".")) return true; // a single word such as "localhost" or "db"
  return /(^|\.)(localhost|local|internal|lan|home|corp|intranet|private)$/.test(h);
}

export type Resolver = (host: string, options: { all: true }) => Promise<{ address: string; family: number }[]>;

/** The address to connect to, or null if the name does not resolve or ANY of its addresses is not public. */
export async function resolvePublic(host: string, resolver: Resolver = lookup as unknown as Resolver): Promise<{ address: string; family: 4 | 6 } | null> {
  const bare = host.replace(/^\[|\]$/g, "");
  const literal = isIP(bare);
  if (literal) return isPublicIp(bare) ? { address: bare, family: literal as 4 | 6 } : null;
  try {
    const all = await resolver(bare, { all: true });
    if (!all.length || !all.every((a) => isPublicIp(a.address))) return null;
    return { address: all[0].address, family: (all[0].family === 6 ? 6 : 4) };
  } catch {
    return null;
  }
}
