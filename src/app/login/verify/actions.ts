"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { accessState, canSignIn } from "@/lib/platform/subscription";
import { PENDING_COOKIE, formatRecoveryCode, hashRecoveryCode, normalizeRecoveryCode, readPending } from "@/lib/auth/mfa";
import { finishSignIn, type SignInUser } from "@/lib/auth/sign-in";
import { verifyTotp } from "@/lib/auth/totp";
import { clientIp } from "@/lib/security/client-ip";
import { checkLimit, clearFailures, forIp, POLICIES, recordFailure, worstLimit } from "@/lib/security/rate-limit";

export type VerifyState = { error?: string };

/** Second step of signing in: the code from the authenticator app, or one recovery code. */
export async function verifyLogin(_prev: VerifyState, form: FormData): Promise<VerifyState> {
  const { t } = await getT();
  const jar = await cookies();
  const pending = await readPending(jar.get(PENDING_COOKIE)?.value);
  if (!pending) redirect("/login?expired=1");

  const ip = clientIp(await headers());
  const userKey = `mfa|user|${pending.userId}`;
  const ipKey = `mfa|ip|${ip}`;
  const limit = worstLimit([await checkLimit(userKey, POLICIES.mfaUser), await checkLimit(ipKey, forIp(POLICIES.loginIp, ip))]);
  if (limit === "limited") return { error: t("mfa.err.limited") };
  if (limit === "unavailable") return { error: t("mfa.err.unavailable") };

  const user = await db.user.findUnique({
    where: { id: pending.userId },
    include: { organization: { select: { defaultLocale: true, status: true, paidUntil: true, trialEndsAt: true, deletedAt: true, isPlatform: true } } },
  });
  // The proof is only good while the account is the same as when the password was checked.
  if (!user || !user.active || user.sessionVersion !== pending.sv || !user.totpEnabledAt || !user.totpSecretEnc || !canSignIn(accessState(user.organization))) redirect("/login?expired=1");

  const typed = String(form.get("code") ?? "").trim();
  let usedRecovery = false;
  let ok = false;

  const asCode = typed.replace(/\s/g, "");
  if (/^\d{6}$/.test(asCode)) {
    let step: number | null = null;
    try {
      step = verifyTotp(decrypt(user.totpSecretEnc), asCode, Date.now(), user.totpLastStep);
    } catch (e) {
      console.error("Could not read the authenticator secret:", e);
    }
    if (step !== null) {
      // Claim the step only if nobody used a newer one in the meantime, so two requests with the same code cannot both succeed.
      const claimed = await db.user.updateMany({ where: { id: user.id, organizationId: user.organizationId, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] }, data: { totpLastStep: step } });
      ok = claimed.count === 1;
    }
  } else {
    const code = normalizeRecoveryCode(typed);
    if (code) {
      const used = await db.recoveryCode.updateMany({ where: { userId: user.id, codeHash: hashRecoveryCode(user.id, code), usedAt: null }, data: { usedAt: new Date() } });
      ok = usedRecovery = used.count === 1;
    }
  }

  if (!ok) {
    await recordFailure(userKey, POLICIES.mfaUser);
    await recordFailure(ipKey, forIp(POLICIES.loginIp, ip));
    await db.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, action: "LOGIN_MFA_FAILED", entity: "User", entityId: user.id, meta: { address: { new: ip } } } }).catch(() => undefined);
    return { error: t("mfa.err.code") };
  }

  await clearFailures(userKey);
  jar.delete({ name: PENDING_COOKIE, path: "/login" });
  if (usedRecovery) {
    await db.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, action: "RECOVERY_CODE_USED", entity: "User", entityId: user.id } }).catch(() => undefined);
  }
  void formatRecoveryCode;
  // After a recovery code the person is taken to the security page to make fresh codes and, if the phone is lost, a new authenticator.
  return finishSignIn(user as unknown as SignInUser, pending.next ?? null, usedRecovery ? { to: "/account/security?recovered=1" } : undefined);
}

export async function cancelVerify(): Promise<void> {
  (await cookies()).delete({ name: PENDING_COOKIE, path: "/login" });
  redirect("/login");
}
