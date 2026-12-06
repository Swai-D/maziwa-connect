import { SignJWT, jwtVerify } from "jose";
import { isLocale, type Locale } from "@/i18n";
import { isRole, type Role } from "./permissions";

export const SESSION_COOKIE = "mc_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours

export type Session = {
  userId: string;
  organizationId: string;
  centerId: string | null;
  name: string;
  email: string;
  role: Role;
  /** The user's own language, or the organisation default at sign-in. */
  locale?: Locale;
  /** The user's session version when this cookie was made; a later version means the cookie was revoked. */
  sv?: number;
};

function key(secret = process.env.AUTH_SECRET): Uint8Array {
  if (!secret || secret.length < 16 || secret === "change-me") {
    throw new Error("AUTH_SECRET is missing or too weak (use: openssl rand -base64 32)");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(session: Session, secret?: string): Promise<string> {
  return new SignJWT({ ...session })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key(secret));
}

/** Returns the session, or null for anything missing, expired, tampered or malformed. */
export async function readSession(
  token: string | undefined,
  secret?: string,
): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), { algorithms: ["HS256"] });
    const { userId, organizationId, centerId, name, email, role, locale, sv } = payload as Record<string, unknown>;
    if (
      typeof userId !== "string" ||
      typeof organizationId !== "string" ||
      typeof name !== "string" ||
      typeof email !== "string" ||
      !isRole(role)
    ) {
      return null;
    }
    return {
      userId,
      organizationId,
      centerId: typeof centerId === "string" ? centerId : null,
      name,
      email,
      role,
      ...(isLocale(locale) ? { locale } : {}),
      ...(typeof sv === "number" && Number.isInteger(sv) ? { sv } : {}),
    };
  } catch {
    return null;
  }
}
