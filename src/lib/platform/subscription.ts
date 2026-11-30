/** Whether a shop may use the system right now. Pure, so the rules are easy to test and to explain. */
export type OrgFacts = {
  status: "ACTIVE" | "TRIAL" | "SUSPENDED";
  paidUntil: Date | null;
  trialEndsAt: Date | null;
  deletedAt: Date | null;
  isPlatform?: boolean;
};

/** active = full use; grace = full use with a warning; readonly = can look, cannot change; suspended = locked out. */
export type AccessState = "active" | "grace" | "readonly" | "suspended";

export const GRACE_DAYS = 7;
export const READONLY_DAYS = 7;
const DAY = 86_400_000;

export function accessState(o: OrgFacts, now: Date = new Date()): AccessState {
  if (o.isPlatform) return "active";
  if (o.deletedAt || o.status === "SUSPENDED") return "suspended";
  const end = o.status === "TRIAL" ? o.trialEndsAt : o.paidUntil;
  if (!end) return "active";
  const late = now.getTime() - end.getTime();
  if (late <= 0) return "active";
  if (late <= GRACE_DAYS * DAY) return "grace";
  if (late <= (GRACE_DAYS + READONLY_DAYS) * DAY) return "readonly";
  return "suspended";
}

/** Whole days left before the paid/trial period ends (negative once past). Null when no end is set. */
export function daysLeft(o: Pick<OrgFacts, "status" | "paidUntil" | "trialEndsAt">, now: Date = new Date()): number | null {
  const end = o.status === "TRIAL" ? o.trialEndsAt : o.paidUntil;
  return end ? Math.ceil((end.getTime() - now.getTime()) / DAY) : null;
}

export const canSignIn = (s: AccessState) => s !== "suspended";
export const canChange = (s: AccessState) => s === "active" || s === "grace";
