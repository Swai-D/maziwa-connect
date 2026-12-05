import http from "node:http";
import type { LookupFunction } from "node:net";
import https from "node:https";
import { resolvePublic, type Resolver } from "./ssrf";

export class BlockedAddressError extends Error {
  constructor() {
    super("blocked_address");
    this.name = "BlockedAddressError";
  }
}

export type SafePostOptions = {
  headers: Record<string, string>;
  body: string;
  timeoutMs?: number;
  /** Development only: allow http and addresses on this machine. */
  allowLocal?: boolean;
  resolver?: Resolver;
  /** Extra trusted certificate authority, for tests with a self-made certificate. */
  ca?: string;
};

/**
 * POST a JSON body to a webhook. The host is resolved once, every address must be public, and the connection is made to exactly
 * that address (so the name cannot be pointed somewhere else between the check and the connection). Redirects are never followed.
 */
export async function safePostJson(url: string, o: SafePostOptions): Promise<{ status: number; ok: boolean }> {
  const u = new URL(url);
  const secure = u.protocol === "https:";
  if (!secure && !(o.allowLocal && u.protocol === "http:")) throw new BlockedAddressError();

  const target = o.allowLocal ? await resolveAny(u.hostname, o.resolver) : await resolvePublic(u.hostname, o.resolver);
  if (!target) throw new BlockedAddressError();

  // Node may ask for one address or for a list (it does, for IPv4/IPv6 selection); answer the way it asked.
  const lookup: LookupFunction = (_host, options, cb) => {
    if (options.all) (cb as unknown as (e: null, all: { address: string; family: number }[]) => void)(null, [{ address: target.address, family: target.family }]);
    else cb(null, target.address, target.family);
  };

  return new Promise((resolve, reject) => {
    const req = (secure ? https : http).request(
      {
        hostname: u.hostname.replace(/^\[|\]$/g, ""),
        port: u.port || (secure ? 443 : 80),
        path: `${u.pathname}${u.search}`,
        method: "POST",
        headers: { ...o.headers, "Content-Length": Buffer.byteLength(o.body) },
        lookup,
        ...(secure ? { servername: u.hostname, ...(o.ca ? { ca: o.ca } : {}) } : {}),
      },
      (res) => {
        res.resume();
        res.on("end", () => resolve({ status: res.statusCode ?? 0, ok: (res.statusCode ?? 0) >= 200 && (res.statusCode ?? 0) < 300 }));
      },
    );
    req.setTimeout(o.timeoutMs ?? 5000, () => req.destroy(Object.assign(new Error("timeout"), { name: "AbortError" })));
    req.on("error", reject);
    req.end(o.body);
  });
}

async function resolveAny(host: string, resolver?: Resolver) {
  const { lookup } = await import("node:dns/promises");
  const bare = host.replace(/^\[|\]$/g, "");
  const all = await (resolver ?? (lookup as unknown as Resolver))(bare, { all: true });
  return all.length ? { address: all[0].address, family: (all[0].family === 6 ? 6 : 4) as 4 | 6 } : null;
}
