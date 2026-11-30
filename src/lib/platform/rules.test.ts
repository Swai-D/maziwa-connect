import { describe, expect, it } from "vitest";
import { deleteConfirmed, tempPassword, validateNewShop, validateShopEdit } from "./rules";

const ok = { name: "Mwanga Dairy", ownerName: "Asha Mwanga", ownerEmail: " Asha@Mwanga.co.tz ", plan: "standard" };

describe("validateNewShop", () => {
  it("fills sensible defaults and cleans the email", () => {
    const r = validateNewShop(ok);
    expect(r).toMatchObject({ ok: true, value: { centerName: "Main Center", plan: "standard", trialDays: 14, ownerEmail: "asha@mwanga.co.tz", region: null } });
  });
  it("rejects bad input with a specific error", () => {
    expect(validateNewShop({ ...ok, name: "x" })).toEqual({ ok: false, error: "platform.err.name" });
    expect(validateNewShop({ ...ok, ownerName: "" })).toEqual({ ok: false, error: "platform.err.owner" });
    expect(validateNewShop({ ...ok, ownerEmail: "nope" })).toEqual({ ok: false, error: "platform.err.email" });
    expect(validateNewShop({ ...ok, plan: "Gold!" })).toEqual({ ok: false, error: "platform.err.plan" });
    expect(validateNewShop({ ...ok, trialDays: 400 })).toEqual({ ok: false, error: "platform.err.days" });
    expect(validateNewShop({ ...ok, trialDays: 1.5 })).toEqual({ ok: false, error: "platform.err.days" });
  });
});

describe("validateShopEdit", () => {
  it("cleans and validates", () => {
    expect(validateShopEdit({ name: " Mwanga  Dairy ", ownerName: "Asha", ownerEmail: "A@B.co" })).toEqual({ ok: true, value: { name: "Mwanga Dairy", ownerName: "Asha", ownerEmail: "a@b.co" } });
    expect(validateShopEdit({ name: "x", ownerName: "Asha", ownerEmail: "a@b.co" })).toEqual({ ok: false, error: "platform.err.name" });
    expect(validateShopEdit({ name: "Mwanga", ownerName: "Asha", ownerEmail: "nope" })).toEqual({ ok: false, error: "platform.err.email" });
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
