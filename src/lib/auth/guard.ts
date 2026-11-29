import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { canAccess, homeFor, type Section } from "./permissions";
import { SESSION_COOKIE, readSession, type Session } from "./session";

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  return readSession(jar.get(SESSION_COOKIE)?.value);
}

/** The signed-in person. Also checks the account is still active with the same role, so stopping or changing a
 *  user in Settings takes effect at once instead of when their 8-hour session ends. */
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  let current = null as { active: boolean; role: string; organizationId: string } | null;
  try {
    current = (await db.user.findUnique({ where: { id: session.userId }, select: { active: true, role: true, organizationId: true } })) as { active: boolean; role: string; organizationId: string } | null;
  } catch (e) {
    console.error("Could not check the account:", e);
  }
  if (!current || !current.active || current.role !== session.role || current.organizationId !== session.organizationId) redirect("/login?expired=1"); // the old cookie is still valid, so the login page must let this through
  return session;
}

/** Use at the top of every page and server action: the middleware is a first gate,
 *  this is the authoritative one. */
export async function requireSection(section: Section): Promise<Session> {
  const session = await requireSession();
  if (!canAccess(session.role, section)) redirect(homeFor(session.role));
  return session;
}
