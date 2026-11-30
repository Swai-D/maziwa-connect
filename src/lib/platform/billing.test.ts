import { describe, expect, it } from "vitest";
import { addMonths, listPrice, renewalPeriod, validateNotice, validatePlan, validateRenewal } from "./billing";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (x: Date) => x.toISOString().slice(0, 10);
const good = { months: 1, method: "MOBILE_MONEY", paidOn: "2026-12-01", discount: "", discountReason: "", reference: " ABC123 ", note: "", idempotencyKey: "key-12345678" };

describe("dates and prices", () => {
  it("adds months without overflow", () => {
    expect(iso(addMonths(d("2027-01-31"), 1))).toBe("2027-02-28");
    expect(iso(addMonths(d("2028-01-31"), 1))).toBe("2028-02-29");
    expect(iso(addMonths(d("2026-11-30"), 3))).toBe("2027-02-28");
    expect(iso(addMonths(d("2026-12-15"), 12))).toBe("2027-12-15");
  });
  it("uses the annual price for twelve months when set", () => {
    expect(listPrice({ monthlyPrice: 50_000, annualPrice: 500_000 }, 12)).toBe(500_000);
    expect(listPrice({ monthlyPrice: 50_000, annualPrice: null }, 12)).toBe(600_000);
    expect(listPrice({ monthlyPrice: 50_000, annualPrice: 500_000 }, 3)).toBe(150_000);
  });
  it("starts from the current end date if still ahead, otherwise from the payment day", () => {
    expect(iso(renewalPeriod(d("2026-12-20"), d("2026-12-01"), 1).start)).toBe("2026-12-20");
    expect(iso(renewalPeriod(d("2026-12-20"), d("2026-12-01"), 1).end)).toBe("2027-01-20");
    expect(iso(renewalPeriod(d("2026-10-01"), d("2026-12-01"), 1).start)).toBe("2026-12-01");
    expect(iso(renewalPeriod(null, d("2026-12-01"), 12).end)).toBe("2027-12-01");
  });
});

describe("validateRenewal", () => {
  const today = d("2026-12-01");
  it("accepts a clean payment", () => {
    expect(validateRenewal(good, 50_000, today)).toMatchObject({ ok: true, value: { months: 1, reference: "ABC123", discount: 0, discountReason: null } });
  });
  it("rejects bad months, method, date and future dates", () => {
    expect(validateRenewal({ ...good, months: 2 }, 1, today)).toEqual({ ok: false, error: "platform.err.months" });
    expect(validateRenewal({ ...good, method: "BITCOIN" }, 1, today)).toEqual({ ok: false, error: "platform.err.method" });
    expect(validateRenewal({ ...good, paidOn: "01/12/2026" }, 1, today)).toEqual({ ok: false, error: "platform.err.date" });
    expect(validateRenewal({ ...good, paidOn: "2027-01-01" }, 1, today)).toEqual({ ok: false, error: "platform.err.future" });
  });
  it("a discount needs a reason and cannot exceed the price", () => {
    expect(validateRenewal({ ...good, discount: "5000" }, 50_000, today)).toEqual({ ok: false, error: "platform.err.discountReason" });
    expect(validateRenewal({ ...good, discount: 60_000, discountReason: "loyal" }, 50_000, today)).toEqual({ ok: false, error: "platform.err.discountTooBig" });
    expect(validateRenewal({ ...good, discount: "-1" }, 50_000, today)).toEqual({ ok: false, error: "platform.err.discount" });
    expect(validateRenewal({ ...good, discount: 5000, discountReason: "Early payer" }, 50_000, today)).toMatchObject({ ok: true, value: { discount: 5000, discountReason: "Early payer" } });
  });
  it("needs an idempotency key", () => {
    expect(validateRenewal({ ...good, idempotencyKey: "x" }, 1, today).ok).toBe(false);
  });
});

describe("validatePlan", () => {
  const ok = { code: "Standard", name: "Standard", monthlyPrice: "50000", annualPrice: "", maxUsers: "10", maxFarmers: "", maxCenters: "2", active: true, sortOrder: 1 };
  it("cleans and accepts", () => {
    expect(validatePlan(ok)).toMatchObject({ ok: true, value: { code: "standard", monthlyPrice: 50000, annualPrice: null, maxUsers: 10, maxFarmers: null, maxCenters: 2 } });
  });
  it("rejects bad values", () => {
    expect(validatePlan({ ...ok, code: "1x" })).toEqual({ ok: false, error: "platform.err.planCode" });
    expect(validatePlan({ ...ok, monthlyPrice: 0 })).toEqual({ ok: false, error: "platform.err.price" });
    expect(validatePlan({ ...ok, annualPrice: "0" })).toEqual({ ok: false, error: "platform.err.price" });
    expect(validatePlan({ ...ok, maxUsers: "-3" })).toEqual({ ok: false, error: "platform.err.limit" });
  });
});

describe("validateNotice", () => {
  it("needs a reference or a message", () => {
    expect(validateNotice({ method: "", reference: "", amount: "", message: "" })).toEqual({ ok: false, error: "platform.err.noticeEmpty" });
    expect(validateNotice({ method: "CASH", reference: "R1", amount: "50000", message: "" })).toMatchObject({ ok: true, value: { amount: 50000 } });
    expect(validateNotice({ method: "x", reference: "R1", amount: "", message: "" })).toEqual({ ok: false, error: "platform.err.method" });
  });
});
