"use server";

import { cookies } from "next/headers";
import { db, type Tx } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import type { Key } from "@/i18n";
import { checkLimit, clearFailures, POLICIES, recordFailure, worstLimit } from "@/lib/security/rate-limit";
import { PAGE_OPTIONS, PASSWORD_PAGE } from "./gate";
import { requireSession } from "./guard";
import { hashPassword, verifyPassword } from "./password";
import { validateNewPassword } from "./password-policy";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "./session";

export type AccountResult = { ok: true } | { ok: false; error: Key };

/** Make the cookie for this device again, with the user's newest session version, so only this device stays signed in. */
async function keepThisDevice(session: Awaited<ReturnType<typeof requireSession>>, sessionVersion: number) {
  const token = await signSession({ ...session, sv: sessionVersion });
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_TTL_SECONDS });
}

/** A person changes their own password. Everyone else signed in as them, on other devices, is signed out. */
export async function changePassword(current: unknown, next: unknown, confirm: unknown): Promise<AccountResult> {
  const session = await requireSession({ readsOnly: true, ...PAGE_OPTIONS[PASSWORD_PAGE] }); // also works for someone who must change it, before two-step set-up, and in the read-only period
  const key = `pwd|user|${session.userId}`;
  const status = worstLimit([await checkLimit(key, POLICIES.passwordChange)]);
  if (status === "limited") return { ok: false, error: "account.err.limited" };
  if (status === "unavailable") return { ok: false, error: "account.err.unavailable" };

  try {
    const user = (await db.user.findFirst({ where: { id: session.userId, organizationId: session.organizationId }, select: { passwordHash: true, email: true, name: true } })) as { passwordHash: string; email: string; name: string } | null;
    if (!user) return { ok: false, error: "account.err.server" };
    if (typeof current !== "string" || !(await verifyPassword(current, user.passwordHash))) {
      await recordFailure(key, POLICIES.passwordChange);
      return { ok: false, error: "account.err.current" };
    }
    if (typeof next !== "string" || next !== confirm) return { ok: false, error: "account.err.mismatch" };
    const bad = validateNewPassword(next, { email: user.email, name: user.name, current });
    if (bad) return { ok: false, error: bad };

    const passwordHash = await hashPassword(next);
    const version = await db.$transaction(async (tx: Tx) => {
      await tx.user.updateMany({
        where: { id: session.userId, organizationId: session.organizationId },
        data: { passwordHash, passwordChangedAt: new Date(), mustChangePassword: false, sessionVersion: { increment: 1 } },
      });
      const fresh = (await tx.user.findFirst({ where: { id: session.userId, organizationId: session.organizationId }, select: { sessionVersion: true } })) as { sessionVersion: number };
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "PASSWORD_CHANGE", entity: "User", entityId: session.userId, label: user.email, changes: null });
      return fresh.sessionVersion;
    });
    await clearFailures(key);
    await keepThisDevice(session, version);
    return { ok: true };
  } catch (e) {
    console.error("Changing the password failed:", e);
    return { ok: false, error: "account.err.server" };
  }
}

/** Sign out every other browser and phone, keeping this one. */
export async function signOutOtherDevices(): Promise<AccountResult> {
  const session = await requireSession({ readsOnly: true, allowMfaSetup: true });
  try {
    const version = await db.$transaction(async (tx: Tx) => {
      await tx.user.updateMany({ where: { id: session.userId, organizationId: session.organizationId }, data: { sessionVersion: { increment: 1 } } });
      const fresh = (await tx.user.findFirst({ where: { id: session.userId, organizationId: session.organizationId }, select: { sessionVersion: true } })) as { sessionVersion: number };
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "SESSIONS_REVOKED", entity: "User", entityId: session.userId, label: session.email, changes: null });
      return fresh.sessionVersion;
    });
    await keepThisDevice(session, version);
    return { ok: true };
  } catch (e) {
    console.error("Signing out other devices failed:", e);
    return { ok: false, error: "account.err.server" };
  }
}
