import { describe, expect, it } from "vitest";
import { periodRange, summarize, type StatementRow } from "./core";

const at = (iso: string) => new Date(iso);

describe("statement periods", () => {
  it("this month runs from the 1st to today (East Africa time)", () => {
    expect(periodRange("month", at("2026-12-08T10:00:00Z"))).toEqual({ from: "2026-12-01", to: "2026-12-08" });
    // 22:00 UTC on the 31st is already the 1st in Dar es Salaam
    expect(periodRange("month", at("2026-12-31T22:00:00Z"))).toEqual({ from: "2027-01-01", to: "2027-01-01" });
  });
  it("3, 6 and 12 months start the day after the same date earlier", () => {
    expect(periodRange("3m", at("2026-12-08T10:00:00Z"))).toEqual({ from: "2026-09-09", to: "2026-12-08" });
    expect(periodRange("12m", at("2026-12-08T10:00:00Z"))).toEqual({ from: "2025-12-09", to: "2026-12-08" });
  });
  it("does not overflow short months", () => {
    expect(periodRange("6m", at("2026-08-31T10:00:00Z"))).toEqual({ from: "2026-03-01", to: "2026-08-31" });
    expect(periodRange("3m", at("2026-05-31T10:00:00Z")).from).toBe("2026-03-01");
  });
});

const row = (status: string, litres: number, total: number | null): StatementRow => ({ number: "DL-1", date: "2026-12-01", litres, grade: "GRADE_1", pricePerLitre: 1100, total, status });

describe("statement totals", () => {
  it("counts approved money as gross, paid as paid, the rest as pending", () => {
    const t = summarize([row("PAID", 40, 44000), row("SENT_TO_BANK", 20, 22000), row("PENDING_APPROVAL", 10, 11000), row("REJECTED", 5, null)]);
    expect(t).toEqual({ deliveries: 4, litres: 70, gross: 66000, paid: 44000, pending: 22000 });
  });
  it("adds cents exactly", () => {
    const t = summarize([row("PAID", 0.1, 0.1), row("PAID", 0.2, 0.2)]);
    expect(t.litres).toBe(0.3);
    expect(t.paid).toBe(0.3);
  });
  it("is zero for no deliveries", () => {
    expect(summarize([])).toEqual({ deliveries: 0, litres: 0, gross: 0, paid: 0, pending: 0 });
  });
});
