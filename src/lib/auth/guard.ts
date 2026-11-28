import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { canAccess, homeFor, type Section } from "./permissions";
import { SESSION_COOKIE, readSession, type Session } from "./session";

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  return readSession(jar.get(SESSION_COOKIE)?.value);
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/** Use at the top of every page and server action: the middleware is a first gate,
 *  this is the authoritative one. */
export async function requireSection(section: Section): Promise<Session> {
  const session = await requireSession();
  if (!canAccess(session.role, section)) redirect(homeFor(session.role));
  return session;
}
