/**
 * Decides whether a session cookie may still be used, by comparing it with the account as it is now.
 * Kept free of the database so it can be tested.
 */
export type AccountNow = { active: boolean; role: string; organizationId: string; sessionVersion: number; mustChangePassword: boolean };
export type SessionClaims = { role: string; organizationId: string; sv?: number };

/** Why the cookie must be refused, or null when it is still good. Cookies made before session versions existed count as version 0. */
export function sessionProblem(s: SessionClaims, a: AccountNow | null): "gone" | "inactive" | "changed" | "revoked" | null {
  if (!a) return "gone";
  if (!a.active) return "inactive";
  if (a.role !== s.role || a.organizationId !== s.organizationId) return "changed";
  if ((s.sv ?? 0) !== a.sessionVersion) return "revoked";
  return null;
}
