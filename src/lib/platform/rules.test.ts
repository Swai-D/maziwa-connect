import { describe, expect, it } from "vitest";
import { deleteConfirmed, renewedUntil, tempPassword, validateNewShop, validateRenewDays } from "./rules";

const ok = { name: "Mwanga Dairy", ownerName: "Asha Mwanga", ownerEmail: " Asha@Mwanga.co.tz " };

describe("validateNewShop", () => {
  it("fills sensible defaults and cleans the email", () => {
    const r = validateNewShop(ok);
    expect(r).toMatchObject({ ok: true, value: { centerName: "Main Center", plan: "standard", trialDays: 14, ownerEmail: "asha@mwanga.co.tz", region: null } });
  });
  it("rejects bad input with a specific error", () => {
    expect(validateNewShop({ ...ok, name: "x" })).toEqual({ ok: false, error: "platform.err.name" });
    expect(validateNewShop({ ...ok, ownerName: "" })).toEqual({ ok: false, error: "platform.err.owner" });
    expect(validateNewShop({ ...ok, ownerEmail: "nope" })).toEqual({ ok: false, error: "platform.err.email" });
    expect(validateNewShop({ ...ok, plan: "gold" })).toEqual({ ok: false, error: "platform.err.plan" });
    expect(validateNewShop({ ...ok, trialDays: 400 })).toEqual({ ok: false, error: "platform.err.days" });
    expect(validateNewShop({ ...ok, trialDays: 1.5 })).toEqual({ ok: false, error: "platform.err.days" });
  });
});

describe("renewal", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  it("counts from today when expired and from the end date when still running", () => {
    expect(renewedUntil(new Date("2026-11-01T00:00:00Z"), 30, now).toISOString()).toBe("2026-12-31T00:00:00.000Z");
    expect(renewedUntil(new Date("2026-12-10T00:00:00Z"), 30, now).toISOString()).toBe("2027-01-09T00:00:00.000Z");
    expect(renewedUntil(null, 1, now).toISOString()).toBe("2026-12-02T00:00:00.000Z");
  });
  it("accepts only whole days in range", () => {
    expect(validateRenewDays("30")).toBe(30);
    for (const bad of [0, -1, 2.5, 5000, "x", null]) expect(validateRenewDays(bad)).toBeNull();
  });
});

describe("helpers", () => {
  it("makes distinct readable temporary passwords", () => {
    const a = tempPassword();
    expect(a).toHaveLength(14);
    expect(a).toMatch(/^[A-Za-z0-9]+$/);
    expect(a).not.toMatch(/[0OIl1]/);
    expect(tempPassword()).not.toBe(a);
  });
  it("needs the exact shop name to delete", () => {
    expect(deleteConfirmed(" Mwanga Dairy ", "Mwanga Dairy")).toBe(true);
    expect(deleteConfirmed("mwanga dairy", "Mwanga Dairy")).toBe(false);
    expect(deleteConfirmed(undefined, "Mwanga Dairy")).toBe(false);
  });
});
