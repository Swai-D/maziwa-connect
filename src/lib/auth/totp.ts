import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** One-time codes from an authenticator app (RFC 6238: HMAC-SHA1, 6 digits, 30-second steps), written with the standard library only. */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const STEP_SECONDS = 30;
export const DIGITS = 6;

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const s = input.toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of s) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("not base32");
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** 20 random bytes, shown to the person as 32 letters and digits. */
export const newTotpSecret = () => base32Encode(randomBytes(20));

export function hotp(secret: Buffer, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", secret).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** DIGITS).padStart(DIGITS, "0");
}

export const stepAt = (ms: number) => Math.floor(ms / 1000 / STEP_SECONDS);
export const totpAt = (secretB32: string, ms: number) => hotp(base32Decode(secretB32), stepAt(ms));

/**
 * The step a code belongs to, or null. A code is accepted one step either side of now (clocks drift) and only if its step is
 * newer than the last one used, so a code that was shown on a screen or over a shoulder cannot be used again.
 */
export function verifyTotp(secretB32: string, code: string, nowMs: number, lastStep: number | null, window = 1): number | null {
  const c = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const secret = base32Decode(secretB32);
  const now = stepAt(nowMs);
  let hit: number | null = null;
  for (let step = now - window; step <= now + window; step++) {
    const want = Buffer.from(hotp(secret, step));
    const got = Buffer.from(c);
    if (want.length === got.length && timingSafeEqual(want, got) && step > (lastStep ?? -1) && (hit === null || step > hit)) hit = step;
  }
  return hit;
}

export function otpauthUri(o: { secret: string; email: string; issuer?: string }): string {
  const issuer = o.issuer ?? "Agrismart";
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(o.email)}?secret=${o.secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}
