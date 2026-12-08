import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isLocale } from "@/i18n";
import { db } from "@/lib/db";
import { homeFor } from "./permissions";
import { safeNext } from "./redirect";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "./session";
import type { Role } from "./permissions";

export type SignInUser = {
  id: string;
  organizationId: string;
  centerId: string | null;
  name: string;
  email: string;
  role: Role;
  sessionVersion: number;
  locale: string | null;
  mustChangePassword: boolean;
  organization: { defaultLocale: string | null };
};

/** The one place a session cookie is first made: after the password, and after the code when two-step verification is on. */
export async function finishSignIn(user: SignInUser, next: FormDataEntryValue | string | null | undefined, extra?: { to?: string }): Promise<never> {
  const locale = user.locale ?? user.organization.defaultLocale;
  const token = await signSession({
    userId: user.id,
    organizationId: user.organizationId,
    centerId: user.centerId,
    name: user.name,
    email: user.email,
    role: user.role,
    sv: user.sessionVersion,
    ...(isLocale(locale) ? { locale: locale as "en" | "sw" } : {}),
  });
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_TTL_SECONDS });
  await db.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, action: "LOGIN", entity: "User", entityId: user.id } });

  if (user.mustChangePassword) redirect("/account/password"); // a password someone else chose: pick your own first
  if (extra?.to) redirect(extra.to);
  redirect(safeNext(next ?? null, user.role) ?? homeFor(user.role));
}
