import { NextResponse, type NextRequest } from "next/server";
import { canAccess, homeFor, sectionForPath } from "@/lib/auth/permissions";
import { SESSION_COOKIE, readSession } from "@/lib/auth/session";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);

  // Public pages: anyone with a receipt code can check it; farmers can track a delivery.
  if (pathname === "/verify" || pathname.startsWith("/verify/") || pathname === "/track") return NextResponse.next();
  // The legal pages must be readable before anyone has an account.
  if (pathname === "/privacy" || pathname === "/terms") return NextResponse.next();

  if (pathname === "/login" || pathname === "/lock") {
    if (session && pathname === "/login" && !req.nextUrl.searchParams.has("expired") && !req.nextUrl.searchParams.has("suspended")) {
      return NextResponse.redirect(new URL(homeFor(session.role), req.url));
    }
    return NextResponse.next();
  }

  if (!session) return NextResponse.redirect(new URL("/login", req.url));

  if (pathname === "/") return NextResponse.redirect(new URL(homeFor(session.role), req.url));

  const section = sectionForPath(pathname);
  if (section && !canAccess(session.role, section)) {
    return NextResponse.redirect(new URL(homeFor(session.role), req.url));
  }
  return NextResponse.next();
}

export const config = {
  // Everything except static files, Next internals and the health check.
  // /api/v1 is the bank API: it uses API keys, not the browser session, so the session gate must not touch it.
  matcher: ["/((?!_next/|assets/|api/health|api/v1/|favicon.ico).*)"],
};
