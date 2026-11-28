import { canAccess, sectionForPath, type Role } from "./permissions";

/** Only follow a "go back to" path if it is a plain in-app path this role may open. */
export function safeNext(raw: unknown, role: Role): string | null {
  if (typeof raw !== "string") return null;
  if (!/^\/[a-z0-9\-/]*$/i.test(raw) || raw.startsWith("//")) return null;
  const section = sectionForPath(raw);
  return section && canAccess(role, section) ? raw : null;
}
