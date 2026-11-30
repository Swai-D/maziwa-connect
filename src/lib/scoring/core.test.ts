import { describe, expect, it } from "vitest";
import { addDays, assessLoan, computeScore, daysBetween, DEFAULT_CONFIG, type DeliveryInput } from "./core";

const AS_OF = "2026-11-30";

/** One delivery per day from `from` to `to` (inclusive). */
function daily(from: string, to: string, over: Partial<DeliveryInput> = {}, litres = 20, perLitre = 800): DeliveryInput[] {
  const out: DeliveryInput[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    out.push({ date: d, litres, grade: "GRADE_1", total: litres * perLitre, status: "PAID", ...over });
  }
  return out;
}

describe("date helpers", () => {
  it("counts days and adds days across month ends", () => {
    expect(daysBetween("2026-02-27", "2026-03-02")).toBe(3);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("computeScore: when there is not enough to score", () => {
  it("returns NO_DATA for a farmer with no deliveries", () => {
    const r = computeScore([], AS_OF);
    expect(r.status).toBe("NO_DATA");
    expect(r.score).toBeNull();
    expect(r.band).toBeNull();
    expect(r.confidence).toBe("NONE");
  });

  it("ignores draft, rejected and future deliveries", () => {
    const rows = [
      ...daily("2026-11-20", "2026-11-25", { status: "DRAFT" }),
      ...daily("2026-11-20", "2026-11-25", { status: "REJECTED" }),
      ...daily("2026-12-05", "2026-12-08"),
    ];
    expect(computeScore(rows, AS_OF).status).toBe("NO_DATA");
  });

  it("marks a new farmer as INSUFFICIENT_HISTORY and gives no band", () => {
    const r = computeScore(daily("2026-11-20", "2026-11-30"), AS_OF);
    expect(r.status).toBe("INSUFFICIENT_HISTORY");
    expect(r.band).toBeNull();
    expect(r.confidence).toBe("LOW");
    expect(r.concerns).toContain("SHORT_HISTORY");
    expect(r.concerns).toContain("NEEDS_MORE_MONTHS");
    expect(r.affordability.maxMonthlyDeduction).toBeNull();
  });
});

describe("computeScore: a strong farmer", () => {
  const rows = daily("2025-09-01", "2026-11-30");
  const r = computeScore(rows, AS_OF);

  it("scores high, band A, high confidence", () => {
    expect(r.status).toBe("SCORED");
    expect(r.score).toBeGreaterThanOrEqual(95);
    expect(r.band).toBe("A");
    expect(r.confidence).toBe("HIGH");
    expect(r.concerns).toEqual([]);
  });

  it("explains itself: the parts add up to the score", () => {
    const sum = r.components.reduce((s, c) => s + c.points, 0);
    expect(Math.abs(sum - (r.score as number))).toBeLessThanOrEqual(1);
    expect(r.components.map((c) => c.key)).toEqual(["tenure", "regularity", "stability", "quality", "income"]);
    expect(r.components.reduce((s, c) => s + c.max, 0)).toBe(100);
  });

  it("works out affordability from approved income", () => {
    // 20 L x 800 TZS x 30 days = 480,000 a month; cautious share is 30%
    expect(r.affordability.conservativeMonthlyIncome).toBeGreaterThan(440_000);
    expect(r.affordability.maxMonthlyDeduction).toBe(Math.round((r.affordability.conservativeMonthlyIncome as number) * 0.3));
    expect(r.affordability.indicativeCeiling).toBe((r.affordability.maxMonthlyDeduction as number) * 12);
  });

  it("uses the real first delivery when only recent rows are loaded", () => {
    const recent = rows.filter((x) => x.date >= "2026-06-01");
    const partial = computeScore(recent, AS_OF);
    const full = computeScore(recent, AS_OF, { firstDelivery: "2025-09-01", totalDeliveries: rows.length });
    expect(full.history.months).toBeGreaterThan(partial.history.months);
    expect(full.components[0].points).toBeGreaterThan(partial.components[0].points);
  });
});

describe("computeScore: weak patterns lose points for the right reason", () => {
  const base = daily("2025-09-01", "2026-11-30");
  const strong = computeScore(base, AS_OF);
  const pts = (r: typeof strong, key: string) => r.components.find((c) => c.key === key)!.points;

  it("irregular deliveries lower regularity only", () => {
    const rows = base.filter((_, i) => i % 4 === 0); // every 4th day
    const r = computeScore(rows, AS_OF);
    expect(pts(r, "regularity")).toBeLessThan(pts(strong, "regularity") * 0.6);
    expect(pts(r, "tenure")).toBe(pts(strong, "tenure"));
  });

  it("swinging monthly volume lowers stability and raises an UNSTABLE_VOLUME concern", () => {
    const rows = base.filter((x) => {
      const m = Number(x.date.slice(5, 7));
      return m % 2 === 0 ? true : Number(x.date.slice(8, 10)) <= 4; // even months full, odd months about 4 days
    });
    const r = computeScore(rows, AS_OF);
    expect(pts(r, "stability")).toBeLessThan(5);
    expect(r.concerns).toContain("UNSTABLE_VOLUME");
  });

  it("poor grades lower quality", () => {
    const r = computeScore(daily("2025-09-01", "2026-11-30", { grade: "GRADE_3" }), AS_OF);
    expect(pts(r, "quality")).toBe(0);
    expect(r.concerns).toContain("LOW_QUALITY_SHARE");
  });

  it("low income lowers income points", () => {
    const r = computeScore(daily("2025-09-01", "2026-11-30", {}, 2), AS_OF); // 2 L a day = 48,000 a month
    expect(pts(r, "income")).toBeLessThan(1);
    expect(r.concerns).toContain("LOW_INCOME");
  });

  it("unpaid-price deliveries do not count as income", () => {
    const r = computeScore(daily("2025-09-01", "2026-11-30", { status: "PENDING_APPROVAL", total: null }), AS_OF);
    expect(r.components.find((c) => c.key === "income")!.value).toBe(0);
  });

  it("never goes below 0 or above 100", () => {
    for (const rows of [base, base.slice(0, 40), daily("2026-11-01", "2026-11-30", { grade: "GRADE_4" })]) {
      const s = computeScore(rows, AS_OF).score;
      if (s !== null) {
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe("computeScore: bands follow the thresholds", () => {
  it("maps score ranges to A, B, C, D", () => {
    const rows = daily("2025-09-01", "2026-11-30");
    const cfg = { ...DEFAULT_CONFIG, bands: { A: 101, B: 101, C: 101 } };
    expect(computeScore(rows, AS_OF, {}, cfg).band).toBe("D");
    expect(computeScore(rows, AS_OF, {}, { ...DEFAULT_CONFIG, bands: { A: 101, B: 101, C: 10 } }).band).toBe("C");
    expect(computeScore(rows, AS_OF, {}, { ...DEFAULT_CONFIG, bands: { A: 101, B: 10, C: 5 } }).band).toBe("B");
  });
});

describe("assessLoan", () => {
  const strong = computeScore(daily("2025-09-01", "2026-11-30"), AS_OF);

  it("accepts a repayment inside the deduction capacity and refuses one outside it", () => {
    const cap = strong.affordability.maxMonthlyDeduction as number;
    const fits = assessLoan(strong.affordability, { amount: cap * 12, termMonths: 12 });
    expect(fits).toMatchObject({ assessable: true, affordable: true });
    const tooBig = assessLoan(strong.affordability, { amount: cap * 12 * 2, termMonths: 12 });
    expect(tooBig).toMatchObject({ assessable: true, affordable: false });
  });

  it("cannot assess without whole months of history", () => {
    const young = computeScore(daily("2026-11-01", "2026-11-30"), AS_OF);
    expect(assessLoan(young.affordability, { amount: 100_000, termMonths: 6 })).toEqual({ assessable: false, reason: "NEEDS_HISTORY" });
  });
});
