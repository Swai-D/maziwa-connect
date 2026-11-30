import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { isLocale, type Key } from "@/i18n";
import { isShopRole, type Role } from "@/lib/auth/permissions";

/** Rules for managing users, kept pure so they can be tested. Everything returns a text key for the error. */
export type UserInput = { name: string; email?: string; role: Role; centerId: string | null; locale: string | null };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NEEDS_CENTER: readonly Role[] = ["CENTER_MANAGER", "OPERATOR"];

export function validateUser(raw: { name: unknown; email?: unknown; role: unknown; centerId: unknown; locale: unknown }, creating: boolean): { ok: true; value: UserInput } | { ok: false; error: Key } {
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (name.length < 2 || name.length > 80) return { ok: false, error: "settings.users.err.name" };
  let email: string | undefined;
  if (creating) {
    email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
    if (!EMAIL.test(email) || email.length > 120) return { ok: false, error: "settings.users.err.email" };
  }
  if (!isShopRole(raw.role)) return { ok: false, error: "settings.users.err.role" };
  const centerId = typeof raw.centerId === "string" && raw.centerId ? raw.centerId : null;
  if (NEEDS_CENTER.includes(raw.role) && !centerId) return { ok: false, error: "settings.users.err.center" };
  const locale = raw.locale === null || raw.locale === "" || raw.locale === undefined ? null : isLocale(raw.locale) ? raw.locale : "invalid";
  if (locale === "invalid") return { ok: false, error: "settings.users.err.locale" };
  return { ok: true, value: { name, ...(email ? { email } : {}), role: raw.role, centerId: NEEDS_CENTER.includes(raw.role) ? centerId : null, locale } };
}

export function validatePassword(p: unknown): Key | null {
  if (typeof p !== "string" || p.length < MIN_PASSWORD_LENGTH || p.length > 200) return "settings.users.err.password";
  return null;
}

/** Stops an administrator locking everyone out: you cannot stop or demote yourself, nor the last active administrator. */
export function guardChange(a: { actorId: string; targetId: string; targetRole: Role; targetActive: boolean; newRole: Role; newActive: boolean; activeAdmins: number }): Key | null {
  const losesAdmin = a.targetRole === "ADMIN" && a.targetActive && (a.newRole !== "ADMIN" || !a.newActive);
  if (a.actorId === a.targetId && (a.newRole !== a.targetRole || !a.newActive)) return "settings.users.err.self";
  if (losesAdmin && a.activeAdmins <= 1) return "settings.users.err.lastAdmin";
  return null;
}
