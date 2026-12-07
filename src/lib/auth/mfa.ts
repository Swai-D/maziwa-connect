import { createHash, randomInt } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { CODE_ALPHABET } from "@/lib/track";

export const RECOVERY_COUNT = 8;
export const PENDING_COOKIE = "mc_pending";
export const PENDING_TTL_SECONDS = 5 * 60;
const RECOVERY_LENGTH = 10;

/** Roles that must use two-step verification. MFA_REQUIRED_ROLES overrides (a comma-separated list; empty switches the rule off, for demos). */
export function mfaRequiredFor(role: string, env: Record<string, string | undefined> = process.env): boolean {
  const list = env.MFA_REQUIRED_ROLES ?? "ADMIN,BANK_OFFICER,PLATFORM_ADMIN";
  return list.split(",").map((r) => r.trim()).filter(Boolean).includes(role);
}

export function newRecoveryCodes(pick: (n: number) => number = (n) => randomInt(0, n)): string[] {
  return Array.from({ length: RECOVERY_COUNT }, () => {
    let s = "";
    for (let i = 0; i < RECOVERY_LENGTH; i++) s += CODE_ALPHABET[pick(CODE_ALPHABET.length)];
    return s;
  });
}

export const formatRecoveryCode = (c: string) => `${c.slice(0, 5)}-${c.slice(5)}`;

/** What the person typed, cleaned up: ten letters and digits, or null. */
export function normalizeRecoveryCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.length === RECOVERY_LENGTH ? s : null;
}

/** Only this hash is stored. Mixing in the user id means the same code for two people gives two different hashes. */
export const hashRecoveryCode = (userId: string, code: string) => createHash("sha256").update(`${userId}:${code}`).digest("hex");

// ───────────── the short step between the password and the code ─────────────

function key(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16 || s === "change-me") throw new Error("AUTH_SECRET is missing or too weak");
  return new TextEncoder().encode(s);
}

export type Pending = { userId: string; sv: number; next?: string };

/** Proof that the password was right, valid for five minutes and good only for the code step: it is not a session. */
export async function signPending(p: Pending): Promise<string> {
  return new SignJWT({ purpose: "mfa", sv: p.sv, ...(p.next ? { next: p.next } : {}) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(p.userId)
    .setIssuedAt()
    .setExpirationTime(`${PENDING_TTL_SECONDS}s`)
    .sign(key());
}

export async function readPending(token: string | undefined): Promise<Pending | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (payload.purpose !== "mfa" || typeof payload.sub !== "string" || typeof payload.sv !== "number") return null;
    return { userId: payload.sub, sv: payload.sv, ...(typeof payload.next === "string" ? { next: payload.next } : {}) };
  } catch {
    return null;
  }
}
