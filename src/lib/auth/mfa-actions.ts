"use server";

import { db, type Tx } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { decrypt, encrypt } from "@/lib/crypto";
import type { Key } from "@/i18n";
import { qrSvg } from "@/lib/receipts/qr";
import { checkLimit, clearFailures, POLICIES, recordFailure, worstLimit } from "@/lib/security/rate-limit";
import { requireSession } from "./guard";
import { formatRecoveryCode, hashRecoveryCode, mfaRequiredFor, newRecoveryCodes } from "./mfa";
import { verifyPassword } from "./password";
import { newTotpSecret, otpauthUri, verifyTotp } from "./totp";

type Fail = { ok: false; error: Key };
const fail = (error: Key): Fail => ({ ok: false, error });

const me = async () => requireSession({ readsOnly: true, allowMfaSetup: true });

async function gate(userId: string, policy = POLICIES.mfaUser): Promise<Fail | null> {
  const s = worstLimit([await checkLimit(`mfa|manage|${userId}`, policy)]);
  return s === "limited" ? fail("mfa.err.limited") : s === "unavailable" ? fail("mfa.err.unavailable") : null;
}

/** Begin turning it on: make a secret, keep it (encrypted) but not yet active, and give back what the phone needs to scan. */
export async function startMfaSetup(): Promise<{ ok: true; secret: string; qr: string } | Fail> {
  const session = await me();
  try {
    const user = (await db.user.findFirst({ where: { id: session.userId, organizationId: session.organizationId }, select: { totpEnabledAt: true } })) as { totpEnabledAt: Date | null } | null;
    if (!user) return fail("mfa.err.server");
    if (user.totpEnabledAt) return fail("mfa.err.already");
    const secret = newTotpSecret();
    await db.user.updateMany({ where: { id: session.userId, organizationId: session.organizationId }, data: { totpSecretEnc: encrypt(secret), totpEnabledAt: null, totpLastStep: null } });
    return { ok: true, secret, qr: await qrSvg(otpauthUri({ secret, email: session.email })) };
  } catch (e) {
    console.error("Starting two-step setup failed:", e);
    return fail("mfa.err.server");
  }
}

/** The person types the first code from the app: that proves the phone has the secret, and only then is it switched on. */
export async function confirmMfaSetup(code: unknown): Promise<{ ok: true; codes: string[] } | Fail> {
  const session = await me();
  const blocked = await gate(session.userId);
  if (blocked) return blocked;
  try {
    const user = (await db.user.findFirst({ where: { id: session.userId, organizationId: session.organizationId }, select: { totpSecretEnc: true, totpEnabledAt: true } })) as { totpSecretEnc: string | null; totpEnabledAt: Date | null } | null;
    if (!user || user.totpEnabledAt) return fail("mfa.err.already");
    if (!user.totpSecretEnc) return fail("mfa.err.notStarted");
    const step = typeof code === "string" ? verifyTotp(decrypt(user.totpSecretEnc), code, Date.now(), null) : null;
    if (step === null) {
      await recordFailure(`mfa|manage|${session.userId}`, POLICIES.mfaUser);
      return fail("mfa.err.code");
    }
    const codes = newRecoveryCodes();
    await db.$transaction(async (tx: Tx) => {
      await tx.user.updateMany({ where: { id: session.userId, organizationId: session.organizationId }, data: { totpEnabledAt: new Date(), totpLastStep: step } });
      await tx.recoveryCode.deleteMany({ where: { userId: session.userId } });
      await tx.recoveryCode.createMany({ data: codes.map((c) => ({ userId: session.userId, codeHash: hashRecoveryCode(session.userId, c) })) });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "MFA_ENABLED", entity: "User", entityId: session.userId, label: session.email, changes: null });
    });
    await clearFailures(`mfa|manage|${session.userId}`);
    return { ok: true, codes: codes.map(formatRecoveryCode) };
  } catch (e) {
    console.error("Confirming two-step setup failed:", e);
    return fail("mfa.err.server");
  }
}

/** Needs the password again: someone at an unlocked screen must not be able to make new codes. */
async function checkPassword(session: Awaited<ReturnType<typeof me>>, password: unknown): Promise<Fail | { hash: string }> {
  const blocked = await gate(session.userId, POLICIES.passwordChange);
  if (blocked) return blocked;
  const u = (await db.user.findFirst({ where: { id: session.userId, organizationId: session.organizationId }, select: { passwordHash: true, totpSecretEnc: true, totpEnabledAt: true } })) as { passwordHash: string; totpSecretEnc: string | null; totpEnabledAt: Date | null } | null;
  if (!u) return fail("mfa.err.server");
  if (typeof password !== "string" || !(await verifyPassword(password, u.passwordHash))) {
    await recordFailure(`mfa|manage|${session.userId}`, POLICIES.passwordChange);
    return fail("mfa.err.password");
  }
  return { hash: u.passwordHash };
}

export async function regenerateRecoveryCodes(password: unknown): Promise<{ ok: true; codes: string[] } | Fail> {
  const session = await me();
  try {
    const checked = await checkPassword(session, password);
    if ("ok" in checked) return checked;
    const u = (await db.user.findFirst({ where: { id: session.userId, organizationId: session.organizationId }, select: { totpEnabledAt: true } })) as { totpEnabledAt: Date | null } | null;
    if (!u?.totpEnabledAt) return fail("mfa.err.notOn");
    const codes = newRecoveryCodes();
    await db.$transaction(async (tx: Tx) => {
      await tx.recoveryCode.deleteMany({ where: { userId: session.userId } });
      await tx.recoveryCode.createMany({ data: codes.map((c) => ({ userId: session.userId, codeHash: hashRecoveryCode(session.userId, c) })) });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "RECOVERY_CODES_NEW", entity: "User", entityId: session.userId, label: session.email, changes: null });
    });
    return { ok: true, codes: codes.map(formatRecoveryCode) };
  } catch (e) {
    console.error("Making recovery codes failed:", e);
    return fail("mfa.err.server");
  }
}

/** Turning it off needs the password and a current code, and is not allowed for roles that must use it. */
export async function disableMfa(password: unknown, code: unknown): Promise<{ ok: true } | Fail> {
  const session = await me();
  if (mfaRequiredFor(session.role)) return fail("mfa.err.required");
  try {
    const checked = await checkPassword(session, password);
    if ("ok" in checked) return checked;
    const u = (await db.user.findFirst({ where: { id: session.userId, organizationId: session.organizationId }, select: { totpSecretEnc: true, totpEnabledAt: true, totpLastStep: true } })) as { totpSecretEnc: string | null; totpEnabledAt: Date | null; totpLastStep: number | null } | null;
    if (!u?.totpEnabledAt || !u.totpSecretEnc) return fail("mfa.err.notOn");
    const step = typeof code === "string" ? verifyTotp(decrypt(u.totpSecretEnc), code, Date.now(), u.totpLastStep) : null;
    if (step === null) {
      await recordFailure(`mfa|manage|${session.userId}`, POLICIES.mfaUser);
      return fail("mfa.err.code");
    }
    await db.$transaction(async (tx: Tx) => {
      await tx.user.updateMany({ where: { id: session.userId, organizationId: session.organizationId }, data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null, sessionVersion: { increment: 1 } } });
      await tx.recoveryCode.deleteMany({ where: { userId: session.userId } });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "MFA_DISABLED", entity: "User", entityId: session.userId, label: session.email, changes: null });
    });
    return { ok: true };
  } catch (e) {
    console.error("Turning off two-step verification failed:", e);
    return fail("mfa.err.server");
  }
}


