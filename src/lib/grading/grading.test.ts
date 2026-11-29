import { describe, expect, it } from "vitest";
import { DEFAULT_PRICES, DEFAULT_RULES } from "./default-rules";
import { gradeMilk, parseReadings, parseRules, rulesSchema, type GradingRules } from "./engine";
import { priceDelivery, validatePrices } from "../pricing";

const rules = parseRules(DEFAULT_RULES);
// Only the tests the TDB table marks as required, all at Grade 1 values.
const good = { alcohol: "negative75", odour: "normal", appearance: "normal", density: 1.032 };
const grade = (extra: Record<string, number | string> = {}) => gradeMilk(rules, { ...good, ...extra });

describe("TDB grading engine", () => {
  it("the default rules are valid", () => {
    expect(rulesSchema.safeParse(DEFAULT_RULES).success).toBe(true);
  });

  it("good milk with only the required tests is grade 1", () => {
    expect(grade()).toMatchObject({ grade: "GRADE_1", accepted: true });
  });

  it("the worst test sets the grade, and says which test did it", () => {
    expect(grade({ alcohol: "negative72" })).toMatchObject({ grade: "GRADE_2", limiting: ["alcohol"] });
    expect(grade({ alcohol: "negative68" })).toMatchObject({ grade: "GRADE_3", limiting: ["alcohol"] });
    const r = grade({ density: 1.029, odour: "slight" });
    expect(r.grade).toBe("GRADE_3");
    expect(r.limiting).toEqual(["odour"]);
  });

  it("temperature is recorded but never changes the grade", () => {
    const r = grade({ temperature: 45 });
    expect(r.grade).toBe("GRADE_1");
    expect(r.assessment.find((a) => a.key === "temperature")).toEqual({ key: "temperature", value: 45, grade: null });
  });

  it("density bands", () => {
    expect(grade({ density: 1.034 }).grade).toBe("GRADE_1");
    expect(grade({ density: 1.030 }).grade).toBe("GRADE_1");
    expect(grade({ density: 1.029 }).grade).toBe("GRADE_2");
    expect(grade({ density: 1.028 }).grade).toBe("GRADE_2");
    expect(grade({ density: 1.027 }).grade).toBe("GRADE_3");
    expect(grade({ density: 1.026 }).grade).toBe("GRADE_3");
    expect(grade({ density: 1.025 })).toMatchObject({ grade: "GRADE_4", accepted: false });
  });

  it("alcohol strength decides the grade; positive at 68% is grade 4", () => {
    expect(grade({ alcohol: "negative75" }).grade).toBe("GRADE_1");
    expect(grade({ alcohol: "negative72" }).grade).toBe("GRADE_2");
    expect(grade({ alcohol: "negative68" }).grade).toBe("GRADE_3");
    expect(grade({ alcohol: "positive68" })).toMatchObject({ grade: "GRADE_4", accepted: false });
  });

  it("odour and appearance", () => {
    expect(grade({ odour: "slight" }).grade).toBe("GRADE_3");
    expect(grade({ odour: "bad" })).toMatchObject({ grade: "GRADE_4", accepted: false });
    expect(grade({ appearance: "slight" }).grade).toBe("GRADE_3");
    expect(grade({ appearance: "abnormal" })).toMatchObject({ grade: "GRADE_4", accepted: false });
  });

  it("pH bands", () => {
    expect(grade({ ph: 6.8 }).grade).toBe("GRADE_1");
    expect(grade({ ph: 6.6 }).grade).toBe("GRADE_1");
    expect(grade({ ph: 6.5 }).grade).toBe("GRADE_2");
    expect(grade({ ph: 6.4 }).grade).toBe("GRADE_2");
    expect(grade({ ph: 6.3 }).grade).toBe("GRADE_3");
    expect(grade({ ph: 6.2 }).grade).toBe("GRADE_3");
    expect(grade({ ph: 6.1 })).toMatchObject({ grade: "GRADE_4", accepted: false });
  });

  it("acidity bands", () => {
    expect(grade({ acidity: 0.16 }).grade).toBe("GRADE_1");
    expect(grade({ acidity: 0.18 }).grade).toBe("GRADE_1");
    expect(grade({ acidity: 0.19 }).grade).toBe("GRADE_2");
    expect(grade({ acidity: 0.20 }).grade).toBe("GRADE_2");
    expect(grade({ acidity: 0.21 }).grade).toBe("GRADE_3");
    expect(grade({ acidity: 0.22 }).grade).toBe("GRADE_3");
    expect(grade({ acidity: 0.23 })).toMatchObject({ grade: "GRADE_4", accepted: false });
  });

  it("methylene blue: longer is better", () => {
    expect(grade({ methyleneBlue: 6 }).grade).toBe("GRADE_1");
    expect(grade({ methyleneBlue: 5 }).grade).toBe("GRADE_1");
    expect(grade({ methyleneBlue: 4 }).grade).toBe("GRADE_2");
    expect(grade({ methyleneBlue: 3 }).grade).toBe("GRADE_2");
    expect(grade({ methyleneBlue: 2 }).grade).toBe("GRADE_3");
    expect(grade({ methyleneBlue: 1 }).grade).toBe("GRADE_3");
    expect(grade({ methyleneBlue: 0.9 })).toMatchObject({ grade: "GRADE_4", accepted: false });
  });

  it("total plate count: lower is better", () => {
    expect(grade({ tpc: 100_000 }).grade).toBe("GRADE_1");
    expect(grade({ tpc: 200_000 }).grade).toBe("GRADE_1");
    expect(grade({ tpc: 500_000 }).grade).toBe("GRADE_2");
    expect(grade({ tpc: 1_000_000 }).grade).toBe("GRADE_2");
    expect(grade({ tpc: 2_000_000 }).grade).toBe("GRADE_3");
    expect(grade({ tpc: 5_000_000 }).grade).toBe("GRADE_3");
    expect(grade({ tpc: 5_000_001 })).toMatchObject({ grade: "GRADE_4", accepted: false });
  });

  it("fat is a TBS floor, not a grade: below 3.25% is rejected", () => {
    expect(grade({ fat: 4.2 }).grade).toBe("GRADE_1");
    expect(grade({ fat: 3.25 }).grade).toBe("GRADE_1");
    expect(grade({ fat: 3.24 })).toMatchObject({ grade: "GRADE_4", accepted: false });
  });

  it("refuses to grade without a required test", () => {
    expect(() => gradeMilk(rules, { alcohol: "negative75", odour: "normal", density: 1.032 })).toThrow(/appearance/);
  });

  it("rejects broken rules", () => {
    expect(() => parseRules({ parameters: [] })).toThrow(/Invalid grading rules/);
    expect(() => parseRules({ parameters: [{ key: "x", type: "number", required: true, range: { min: 0, max: 1 }, grades: { GRADE_1: { min: 5, max: 1 } } }] })).toThrow();
    expect(() => parseRules("nonsense")).toThrow();
    expect(() => parseRules({ parameters: [{ key: "x", type: "number", required: true, range: { min: 1, max: 0 } }] })).toThrow(/range min is above max/);
    expect(() => parseRules({
      parameters: [
        { key: "x", type: "number", required: true, range: { min: 0, max: 2 }, grades: { GRADE_1: { min: 1.03, max: 1.034 }, GRADE_2: { min: 1.028, max: 1.029 } } },
      ],
    })).toThrow(/numeric grade bands must not leave gaps/);
    expect(() => parseRules({
      parameters: [
        { key: "x", type: "choice", required: true, options: ["a", "b"], grades: { GRADE_1: { allowed: ["missing"] } } },
      ],
    })).toThrow(/grade allowed option must exist in parameter options/);
    // A profile where nothing decides the grade is not usable.
    expect(() => parseRules({ parameters: [{ key: "temperature", type: "number", required: false, range: { min: -5, max: 60 } }] })).toThrow();
    // Graded fields cannot all be optional: otherwise a valid delivery could have no gradeable readings.
    expect(() => parseRules({
      parameters: [
        { key: "temperature", type: "number", required: false, range: { min: -5, max: 60 } },
        { key: "density", type: "number", required: false, range: { min: 1, max: 2 }, grades: { GRADE_1: { min: 1.5 } } },
      ],
    })).toThrow(/at least one required parameter must decide the grade/);
  });

  it("refuses to assign a grade when no grading parameter has a reading", () => {
    const optionalRules: GradingRules = {
      parameters: [
        { key: "graded", type: "choice", required: false, options: ["a", "b"], grades: { GRADE_1: { allowed: ["a"] } } },
        { key: "recordOnly", type: "number", required: false, range: { min: 0, max: 10 } },
      ],
    };
    expect(() => gradeMilk(optionalRules, { recordOnly: 5 })).toThrow(
      /At least one grading parameter must have a reading/,
    );
  });
});

describe("parseReadings", () => {
  it("accepts typed text, a comma decimal, and skips blank optional tests", () => {
    const r = parseReadings(rules, { temperature: "8,5", alcohol: "negative72", odour: "normal", appearance: "normal", density: "1,031", ph: " 6.7 " });
    expect(r).toEqual({
      ok: true,
      readings: { temperature: 8.5, alcohol: "negative72", odour: "normal", appearance: "normal", density: 1.031, ph: 6.7 },
    });
  });

  it("reports missing, wrong, out-of-range and unknown-option values", () => {
    const r = parseReadings(rules, { alcohol: "maybe", odour: "", appearance: "", density: "1,5", ph: "abc" });
    expect(r).toEqual({ ok: false, errors: { alcohol: "option", odour: "required", appearance: "required", density: "range", ph: "invalid" } });
  });
});

describe("pricing", () => {
  it("multiplies without floating-point drift", () => {
    expect(priceDelivery(12.34, 1050.5)).toBe(12963.17);
    expect(priceDelivery(0.1, 0.2)).toBe(0.02);
    expect(priceDelivery(100, DEFAULT_PRICES.GRADE_1)).toBe(110000);
    expect(priceDelivery(33.33, 1100)).toBe(36663);
  });

  it("checks price lists", () => {
    expect(validatePrices({ GRADE_1: 1100, GRADE_2: 1000, GRADE_3: 900 })).toBe("ok");
    expect(validatePrices({ GRADE_1: 1000, GRADE_2: 1000, GRADE_3: 1000 })).toBe("ok");
    expect(validatePrices({ GRADE_1: 900, GRADE_2: 1000, GRADE_3: 800 })).toBe("order");
    expect(validatePrices({ GRADE_1: 0, GRADE_2: 1000, GRADE_3: 800 })).toBe("invalid");
    expect(validatePrices({ GRADE_1: 1100.123, GRADE_2: 1000, GRADE_3: 800 })).toBe("invalid");
    expect(validatePrices({ GRADE_1: NaN, GRADE_2: 1, GRADE_3: 1 })).toBe("invalid");
    // Grade 4 is never paid, so its (null) price does not affect the list.
    expect(validatePrices({ GRADE_1: 1100, GRADE_2: 1000, GRADE_3: 900, GRADE_4: null })).toBe("ok");
  });
});
