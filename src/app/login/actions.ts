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
import { clearFailures, isLimited, recordFailure } from "@/lib/auth/rate-limit";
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
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const key = `${email}|${ip}`;
  if (isLimited(key)) return { error: t("login.tooMany") };

  const user = await db.user.findUnique({
    where: { email },
    include: { organization: { select: { defaultLocale: true, status: true, paidUntil: true, trialEndsAt: true, deletedAt: true, isPlatform: true } } },
  });
  // Always run one bcrypt comparison so timing does not reveal whether the email exists.
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.active || !ok) {
    recordFailure(key);
    return { error: GENERIC };
  }
  clearFailures(key);
  // Right password, but the shop is switched off: say so plainly (only after the password is proven, so this reveals nothing to strangers).
  if (!canSignIn(accessState(user.organization))) return { error: t("login.suspended") };

  const token = await signSession({
    userId: user.id,
    organizationId: user.organizationId,
    centerId: user.centerId,
    name: user.name,
    email: user.email,
    role: user.role,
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
