import { cache } from "react";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { accessState, canChange, canSignIn, daysLeft, type AccessState } from "@/lib/platform/subscription";
import { canAccess, homeFor, type Section } from "./permissions";
import { sessionProblem } from "./revocation";
import { gateFor } from "./gate";
import { SESSION_COOKIE, readSession, type Session } from "./session";

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  return readSession(jar.get(SESSION_COOKIE)?.value);
}

type Account = {
  active: boolean;
  sessionVersion: number;
  mustChangePassword: boolean;
  totpEnabledAt: Date | null;
  role: string;
  organizationId: string;
  organization: { plan: string; status: "ACTIVE" | "TRIAL" | "SUSPENDED"; paidUntil: Date | null; trialEndsAt: Date | null; deletedAt: Date | null; isPlatform: boolean };
} | null;

/** The user and their shop, read once per request. */
const loadAccount = cache(async (userId: string): Promise<Account> => {
  try {
    return (await db.user.findUnique({
      where: { id: userId },
      select: { active: true, sessionVersion: true, mustChangePassword: true, totpEnabledAt: true, role: true, organizationId: true, organization: { select: { plan: true, status: true, paidUntil: true, trialEndsAt: true, deletedAt: true, isPlatform: true } } },
    })) as Account;
  } catch (e) {
    console.error("Could not check the account:", e);
    return null;
  }
});

/** Where this shop stands (full use, grace, read-only, locked), with days left. Null for a missing account. */
export async function accessFor(session: Session): Promise<{ state: AccessState; daysLeft: number | null; plan: string; endsOn: Date | null } | null> {
  const a = await loadAccount(session.userId);
  if (!a) return null;
  return { state: accessState(a.organization), daysLeft: daysLeft({ status: a.organization.status, paidUntil: a.organization.paidUntil, trialEndsAt: a.organization.trialEndsAt }), plan: a.organization.plan, endsOn: a.organization.status === "TRIAL" ? a.organization.trialEndsAt : a.organization.paidUntil };
}

/** True when the request is a form/button action (a write), not a page view. */
async function isAction(): Promise<boolean> {
  try {
    return (await headers()).has("next-action");
  } catch {
    return false;
  }
}

/** The signed-in person. Also checks the account is still active with the same role, and that their shop may still
 *  use the system, so stopping a user or suspending a shop takes effect at once instead of when the 8-hour session ends. */
export async function requireSession(opts: { readsOnly?: boolean; allowPasswordChange?: boolean; allowMfaSetup?: boolean } = {}): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  const current = await loadAccount(session.userId);
  // Gone, stopped, changed role or shop, or signed out from elsewhere (a newer session version): the old cookie is still valid, so the login page must let this through.
  if (sessionProblem(session, current)) redirect("/login?expired=1");
  if (!current) redirect("/login?expired=1");
  // Platform administrators live only in the platform organisation, and nobody else may be in it.
  if ((current.role === "PLATFORM_ADMIN") !== current.organization.isPlatform) redirect("/login?expired=1");
  const state = accessState(current.organization);
  if (!canSignIn(state)) redirect("/login?suspended=1");
  // A password someone else chose must be replaced before anything else.
  // Steps to finish before anything else: your own password, then two-step verification for the roles that must use it.
  const step = gateFor({ mustChangePassword: current.mustChangePassword, totpEnabledAt: current.totpEnabledAt, role: current.role }, opts);
  if (step) redirect(step);
  // Read-only period: pages still open, but anything that changes data is refused.
  if (!opts.readsOnly && !canChange(state) && (await isAction())) redirect("/subscription");
  return session;
}

/** Use at the top of every page and server action: the middleware is a first gate,
 *  this is the authoritative one. */
/** Pass { readsOnly: true } from a server action that must keep working in the read-only period: one that only reads (the assistant), or the "we have paid" notice. */
export async function requireSection(section: Section, opts: { readsOnly?: boolean } = {}): Promise<Session> {
  const session = await requireSession(opts);
  if (!canAccess(session.role, section)) redirect(homeFor(session.role));
  return session;
}
