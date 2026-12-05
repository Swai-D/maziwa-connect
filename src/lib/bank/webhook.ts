import { hostLooksInternal } from "@/lib/security/ssrf";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Webhook signing. Header:  X-Agrismart-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">
 *  The bank recomputes the HMAC with its shared secret and rejects old timestamps (replay protection). */
export function sign(secret: string, timestamp: number, body: string): string {
  const v1 = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${v1}`;
}

/** What the bank runs on its side (kept here so our tests prove the format is verifiable). */
export function verify(secret: string, header: string, body: string, now = Date.now(), toleranceSeconds = 300): boolean {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header);
  if (!m) return false;
  const t = Number(m[1]);
  if (Math.abs(now / 1000 - t) > toleranceSeconds) return false;
  const expected = Buffer.from(sign(secret, t, body).split("v1=")[1], "hex");
  return timingSafeEqual(expected, Buffer.from(m[2], "hex"));
}

/** Only https in production; plain http only to localhost for development. */
export function webhookUrlOk(url: string, production = process.env.NODE_ENV === "production"): boolean {
  try {
    const u = new URL(url);
    if (u.username || u.password) return false;
    if (u.protocol === "https:") return !production || !hostLooksInternal(u.hostname); // production refuses names and addresses that point inside a network
    return !production && u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}
