import { vi } from "vitest";
vi.mock("@/lib/db", () => ({ db: {} }));
import { describe, expect, it } from "vitest";
import { accessState, canChange, canSignIn, daysLeft } from "./subscription";

const now = new Date("2026-12-01T00:00:00Z");
const d = (n: number) => new Date(now.getTime() + n * 86_400_000);
const base = { status: "ACTIVE" as const, paidUntil: null, trialEndsAt: null, deletedAt: null };

describe("accessState", () => {
  it("is active with no end date", () => expect(accessState(base, now)).toBe("active"));
  it("is active until the paid date, then grace, read-only, suspended", () => {
    expect(accessState({ ...base, paidUntil: d(1) }, now)).toBe("active");
    expect(accessState({ ...base, paidUntil: d(-1) }, now)).toBe("grace");
    expect(accessState({ ...base, paidUntil: d(-8) }, now)).toBe("readonly");
    expect(accessState({ ...base, paidUntil: d(-15) }, now)).toBe("suspended");
  });
  it("uses the trial date for trials", () => {
    expect(accessState({ ...base, status: "TRIAL", trialEndsAt: d(3), paidUntil: d(-99) }, now)).toBe("active");
    expect(accessState({ ...base, status: "TRIAL", trialEndsAt: d(-20) }, now)).toBe("suspended");
  });
  it("suspended or deleted shops are locked out whatever the dates say", () => {
    expect(accessState({ ...base, status: "SUSPENDED", paidUntil: d(100) }, now)).toBe("suspended");
    expect(accessState({ ...base, deletedAt: now, paidUntil: d(100) }, now)).toBe("suspended");
  });
  it("the platform organisation is never locked", () => expect(accessState({ ...base, status: "SUSPENDED", isPlatform: true }, now)).toBe("active"));
  it("maps states to what people may do", () => {
    expect(canSignIn("readonly")).toBe(true);
    expect(canSignIn("suspended")).toBe(false);
    expect(canChange("grace")).toBe(true);
    expect(canChange("readonly")).toBe(false);
  });
  it("counts days left", () => {
    expect(daysLeft({ ...base, paidUntil: d(10) }, now)).toBe(10);
    expect(daysLeft(base, now)).toBeNull();
  });
});

import { totals, type ShopRow } from "./queries";
describe("totals", () => {
  const row = (o: Partial<ShopRow>): ShopRow => ({ id: "x", name: "x", plan: "standard", status: "ACTIVE", deleted: false, access: "active", daysLeft: null, paidUntil: null, trialEndsAt: null, createdAt: now, users: 1, farmers: 2, deliveries: 3, lastActivity: null, limitUsers: null, limitFarmers: null, ...o });
  it("counts open shops only", () => {
    const t = totals([row({}), row({ status: "TRIAL" }), row({ access: "readonly" }), row({ deleted: true, access: "suspended" })]);
    expect(t).toEqual({ shops: 3, active: 2, trial: 1, locked: 1, users: 3, farmers: 6, deliveries: 9 });
  });
});
