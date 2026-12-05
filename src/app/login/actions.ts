"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { DUMMY_HASH, verifyPassword } from "@/lib/auth/password";
import { getT } from "@/i18n/server";
import { isLocale } from "@/i18n";
import { accessState, canSignIn } from "@/lib/platform/subscription";
import { homeFor } from "@/lib/auth/permissions";
import { safeNext } from "@/lib/auth/redirect";
import { clientIp } from "@/lib/security/client-ip";
import { checkLimit, clearFailures, dbStore, forIp, POLICIES, recordFailure, worstLimit } from "@/lib/security/rate-limit";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "@/lib/auth/session";

export type LoginState = { error?: string };

const schema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const { t } = await getT();
  const GENERIC = t("login.wrong");
  const parsed = schema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: GENERIC };
  const { email, password } = parsed.data;

  const h = await headers();
  const ip = clientIp(h);
  // Two separate limits: one per account (so changing address does not help a guesser) and one per address (so one machine cannot try many accounts).
  const accountKey = `login|acct|${email}`;
  const ipKey = `login|ip|${ip}`;
  const [account, address] = await Promise.all([checkLimit(accountKey, POLICIES.loginAccount), checkLimit(ipKey, forIp(POLICIES.loginIp, ip))]);
  const limit = worstLimit([account, address]);
  if (limit === "limited") return { error: t("login.tooMany") };
  // The store could not be read: still refuse, but do not blame the person for "too many attempts".
  if (limit === "unavailable") return { error: t("login.unavailable") };

  const user = await db.user.findUnique({
    where: { email },
    include: { organization: { select: { defaultLocale: true, status: true, paidUntil: true, trialEndsAt: true, deletedAt: true, isPlatform: true } } },
  });
  // Always run one bcrypt comparison so timing does not reveal whether the email exists.
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.active || !ok) {
    await recordFailure(accountKey, POLICIES.loginAccount);
    await recordFailure(ipKey, forIp(POLICIES.loginIp, ip));
    if (user) await recordLoginEvent(user.organizationId, user.id, accountKey, ip); // only for real accounts: unknown emails would let anyone fill the log
    return { error: GENERIC };
  }
  await clearFailures(accountKey); // the address counter is not cleared: it counts every account that address tried
  // Right password, but the shop is switched off: say so plainly (only after the password is proven, so this reveals nothing to strangers).
  if (!canSignIn(accessState(user.organization))) return { error: t("login.suspended") };

  const token = await signSession({
    userId: user.id,
    organizationId: user.organizationId,
    centerId: user.centerId,
    name: user.name,
    email: user.email,
    role: user.role,
    sv: user.sessionVersion,
    ...(isLocale(user.locale ?? user.organization.defaultLocale)
      ? { locale: (user.locale ?? user.organization.defaultLocale) as "en" | "sw" }
      : {}),
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  await db.auditLog.create({
    data: { organizationId: user.organizationId, actorId: user.id, action: "LOGIN", entity: "User", entityId: user.id },
  });

  if (user.mustChangePassword) redirect("/account/password"); // a password someone else chose: pick your own first
  redirect(safeNext(form.get("next"), user.role) ?? homeFor(user.role));
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}

/** Lock the screen: drop the session cookie; the lock page asks for the password again. */
export async function lockSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/lock");
}

/** A failed sign-in on a real account is written to that shop's log, and so is the moment the account gets locked. */
async function recordLoginEvent(organizationId: string, userId: string, accountKey: string, ip: string) {
  try {
    const locked = (await dbStore.count(accountKey, Date.now())) === POLICIES.loginAccount.max;
    await db.auditLog.create({
      data: { organizationId, actorId: userId, action: locked ? "LOGIN_LOCKED" : "LOGIN_FAILED", entity: "User", entityId: userId, meta: { address: { new: ip } } },
    });
  } catch (e) {
    console.error("Could not write the sign-in event:", e);
  }
}
