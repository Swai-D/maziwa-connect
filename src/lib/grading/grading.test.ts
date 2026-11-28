import { describe, expect, it } from "vitest";
import { ILLUSTRATIVE_RULES, ILLUSTRATIVE_PRICES } from "./default-rules";
import { gradeMilk, parseReadings, parseRules, rulesSchema } from "./engine";
import { priceDelivery, validatePrices } from "../pricing";

const rules = parseRules(ILLUSTRATIVE_RULES);
const good = { temperature: 8, alcohol: "negative", appearance: "normal" };
const grade = (extra: Record<string, number | string> = {}) => gradeMilk(rules, { ...good, ...extra });

describe("grading engine", () => {
  it("the illustrative rules are valid", () => {
    expect(rulesSchema.safeParse(ILLUSTRATIVE_RULES).success).toBe(true);
  });

  it("good milk with only the required tests is grade 1", () => {
    expect(grade()).toMatchObject({ grade: "GRADE_1", accepted: true });
  });

  it("the worst test sets the grade, and says which test did it", () => {
    const r = grade({ temperature: 12, fat: 3.8 });
    expect(r.grade).toBe("GRADE_2");
    expect(r.limiting).toEqual(["temperature"]);
    expect(grade({ temperature: 20 }).grade).toBe("GRADE_3");
  });

  it("band limits are inclusive", () => {
    expect(grade({ temperature: 10 }).grade).toBe("GRADE_1");
    expect(grade({ temperature: 10.1 }).grade).toBe("GRADE_2");
    expect(grade({ fat: 3.5 }).grade).toBe("GRADE_1");
    expect(grade({ fat: 3.49 }).grade).toBe("GRADE_2");
    expect(grade({ density: 1.032 }).grade).toBe("GRADE_1");
    expect(grade({ density: 1.0321 }).grade).toBe("GRADE_2");
  });

  it("falling outside every band is grade 4, not accepted", () => {
    const cases: Record<string, number | string>[] = [{ temperature: 30 }, { alcohol: "positive" }, { appearance: "abnormal" }, { fat: 1 }, { acidity: 0.3 }, { ph: 6.0 }];
    for (const bad of cases) {
      const r = grade(bad);
      expect(r.grade, JSON.stringify(bad)).toBe("GRADE_4");
      expect(r.accepted).toBe(false);
    }
  });

  it("refuses to grade without a required test", () => {
    expect(() => gradeMilk(rules, { temperature: 8, alcohol: "negative" })).toThrow(/appearance/);
  });

  it("rejects broken rules", () => {
    expect(() => parseRules({ parameters: [] })).toThrow(/Invalid grading rules/);
    expect(() => parseRules({ parameters: [{ key: "x", type: "number", required: true, range: { min: 0, max: 1 }, grades: { GRADE_1: { min: 5, max: 1 } } }] })).toThrow();
    expect(() => parseRules("nonsense")).toThrow();
  });
});

describe("parseReadings", () => {
  it("accepts typed text, a comma decimal, and skips blank optional tests", () => {
    const r = parseReadings(rules, { temperature: "8,5", alcohol: "negative", appearance: "normal", fat: "", ph: " 6.7 " });
    expect(r).toEqual({ ok: true, readings: { temperature: 8.5, alcohol: "negative", appearance: "normal", ph: 6.7 } });
  });

  it("reports missing, wrong, out-of-range and unknown-option values", () => {
    const r = parseReadings(rules, { temperature: "360", alcohol: "maybe", appearance: "", fat: "abc", density: "1,5" });
    expect(r).toEqual({ ok: false, errors: { temperature: "range", alcohol: "option", appearance: "required", fat: "invalid", density: "range" } });
  });
});

describe("pricing", () => {
  it("multiplies without floating-point drift", () => {
    expect(priceDelivery(12.34, 1050.5)).toBe(12963.17);
    expect(priceDelivery(0.1, 0.2)).toBe(0.02);
    expect(priceDelivery(100, ILLUSTRATIVE_PRICES.GRADE_1)).toBe(110000);
    expect(priceDelivery(33.33, 1100)).toBe(36663);
  });

  it("checks price lists", () => {
    expect(validatePrices({ GRADE_1: 1100, GRADE_2: 1000, GRADE_3: 900 })).toBe("ok");
    expect(validatePrices({ GRADE_1: 1000, GRADE_2: 1000, GRADE_3: 1000 })).toBe("ok");
    expect(validatePrices({ GRADE_1: 900, GRADE_2: 1000, GRADE_3: 800 })).toBe("order");
    expect(validatePrices({ GRADE_1: 0, GRADE_2: 1000, GRADE_3: 800 })).toBe("invalid");
    expect(validatePrices({ GRADE_1: 1100.123, GRADE_2: 1000, GRADE_3: 800 })).toBe("invalid");
    expect(validatePrices({ GRADE_1: NaN, GRADE_2: 1, GRADE_3: 1 })).toBe("invalid");
  });
});
