import { describe, expect, it } from "vitest";
import { DEFAULT_RULES } from "./default-rules";
import { parseRules } from "./engine";
import { emptyParam, splitOptions, toForm, toRules } from "./form";

describe("grading form conversion", () => {
  it("round-trips the default rules through the form", () => {
    expect(toRules(toForm(DEFAULT_RULES))).toEqual(DEFAULT_RULES);
  });

  it("keeps record-only parameters without grade bands", () => {
    const param = { ...emptyParam(), key: "temperature", unit: "°C", required: false };
    const rules = toRules([param]);

    expect(rules.parameters[0]).toMatchObject({ key: "temperature", type: "number", required: false, unit: "°C" });
    expect(rules.parameters[0].grades).toBeUndefined();
  });

  it("drops choice options that are no longer listed", () => {
    const param = {
      ...emptyParam(),
      key: "odour",
      type: "choice" as const,
      options: "normal, slight",
      bands: {
        GRADE_1: { min: "", max: "", allowed: ["normal", "removed"] },
        GRADE_2: { min: "", max: "", allowed: [] },
        GRADE_3: { min: "", max: "", allowed: [] },
      },
    };

    expect(toRules([param]).parameters[0].grades).toEqual({ GRADE_1: { allowed: ["normal"] } });
  });

  it("skips empty numeric bands and validates the remaining rules", () => {
    const param = {
      ...emptyParam(),
      key: "density",
      rangeMin: "1",
      rangeMax: "1.1",
      decimals: "3",
      bands: {
        GRADE_1: { min: "1.03", max: "1.034", allowed: [] },
        GRADE_2: { min: "", max: "", allowed: [] },
        GRADE_3: { min: "1.026", max: "1.03", allowed: [] },
      },
    };

    const rules = toRules([param]);
    expect(rules.parameters[0].grades).toEqual({
      GRADE_1: { min: 1.03, max: 1.034 },
      GRADE_3: { min: 1.026, max: 1.03 },
    });
    expect(parseRules(rules)).toEqual(rules);
  });

  it("splits comma separated options without duplicates", () => {
    expect(splitOptions(" normal, slight ,, normal ")).toEqual(["normal", "slight"]);
  });
});
