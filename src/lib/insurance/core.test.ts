import { describe, expect, it } from "vitest";
import type { AnimalView } from "@/lib/herd/core";
import { assessAnimal, assessEligibility, DEFAULT_PRODUCT, type EligibilityInput } from "./core";

const ASOF = "2026-11-30";
const cow = (over: Partial<AnimalView> = {}): AnimalView => ({
  id: "a1",
  tag: "COW-1",
  sex: "FEMALE",
  breed: "CROSS",
  birthDate: "2022-03-15",
  status: "ACTIVE",
  lastVaccinatedAt: "2026-08-01",
  ...over,
});
const input = (over: Partial<EligibilityInput> = {}): EligibilityInput => ({
  consent: true,
  history: { months: 8, deliveries: 200 },
  herd: [cow()],
  asOf: ASOF,
  ...over,
});

describe("assessAnimal", () => {
  it("passes an adult female with current vaccination", () => {
    expect(assessAnimal(cow(), DEFAULT_PRODUCT, ASOF)).toMatchObject({ eligible: true, reasons: [] });
  });
  it("explains each way an animal can fail", () => {
    const r = (a: Partial<AnimalView>) => assessAnimal(cow(a), DEFAULT_PRODUCT, ASOF).reasons;
    expect(r({ status: "SOLD" })).toEqual(["NOT_ACTIVE"]);
    expect(r({ status: "DIED" })).toEqual(["NOT_ACTIVE"]);
    expect(r({ sex: "MALE" })).toEqual(["WRONG_SEX"]);
    expect(r({ birthDate: null })).toEqual(["AGE_UNKNOWN"]);
    expect(r({ birthDate: "2026-02-01" })).toEqual(["TOO_YOUNG"]);
    expect(r({ birthDate: "2015-01-01" })).toEqual(["TOO_OLD"]);
    expect(r({ lastVaccinatedAt: null })).toEqual(["VACCINATION_NOT_RECORDED"]);
    expect(r({ lastVaccinatedAt: "2025-01-01" })).toEqual(["VACCINATION_NOT_CURRENT"]);
  });
  it("lists more than one reason when more than one applies", () => {
    expect(assessAnimal(cow({ birthDate: null, lastVaccinatedAt: null }), DEFAULT_PRODUCT, ASOF).reasons).toEqual(["AGE_UNKNOWN", "VACCINATION_NOT_RECORDED"]);
  });
  it("still lists the age gap of a male when the product covers females only, and does not treat it as fixable", () => {
    expect(assessAnimal(cow({ sex: "MALE", birthDate: null }), DEFAULT_PRODUCT, ASOF).reasons).toEqual(["WRONG_SEX", "AGE_UNKNOWN"]);
  });
  it("accepts either sex when the product covers any animal", () => {
    const any = { ...DEFAULT_PRODUCT, covers: "ANY" as const };
    expect(assessAnimal(cow({ sex: "MALE" }), any, ASOF).eligible).toBe(true);
  });
});

describe("assessEligibility decisions", () => {
  it("ELIGIBLE when consent, history, and at least one animal are all fine", () => {
    const r = assessEligibility(input());
    expect(r.decision).toBe("ELIGIBLE");
    expect(r.reasons).toEqual([]);
    expect(r.eligibleCount).toBe(1);
  });

  it("NOT_ELIGIBLE without consent, whatever else is true", () => {
    const r = assessEligibility(input({ consent: false }));
    expect(r.decision).toBe("NOT_ELIGIBLE");
    expect(r.reasons).toContain("CONSENT_MISSING");
  });

  it("NOT_YET when only the delivery history is short", () => {
    const r = assessEligibility(input({ history: { months: 1.5, deliveries: 12 } }));
    expect(r.decision).toBe("NOT_YET");
    expect(r.reasons).toEqual(["SHORT_HISTORY", "TOO_FEW_DELIVERIES"]);
  });

  it("REVIEW when records are incomplete and completing them would qualify an animal", () => {
    const r = assessEligibility(input({ herd: [cow({ lastVaccinatedAt: null }), cow({ id: "a2", tag: "COW-2", birthDate: null })] }));
    expect(r.decision).toBe("REVIEW");
    expect(r.eligibleCount).toBe(0);
    expect(r.fixableCount).toBe(2);
  });

  it("NOT_ELIGIBLE when no animal could qualify even with complete records", () => {
    const r = assessEligibility(input({ herd: [cow({ sex: "MALE" }), cow({ id: "a2", status: "SOLD" }), cow({ id: "a3", lastVaccinatedAt: "2024-01-01" })] }));
    expect(r.decision).toBe("NOT_ELIGIBLE");
    expect(r.reasons).toEqual(["NO_ELIGIBLE_ANIMALS"]);
    expect(r.fixableCount).toBe(0);
  });

  it("NOT_ELIGIBLE for an empty herd", () => {
    expect(assessEligibility(input({ herd: [] })).decision).toBe("NOT_ELIGIBLE");
  });

  it("NOT_ELIGIBLE when the herd is larger than the product accepts", () => {
    const herd = Array.from({ length: 21 }, (_, i) => cow({ id: `a${i}`, tag: `C-${i}` }));
    const r = assessEligibility(input({ herd }));
    expect(r.decision).toBe("NOT_ELIGIBLE");
    expect(r.reasons).toEqual(["HERD_TOO_LARGE"]);
  });

  it("NOT_YET even when the records also need work, if completing them would qualify an animal", () => {
    const r = assessEligibility(input({ history: { months: 1, deliveries: 10 }, herd: [cow({ lastVaccinatedAt: null })] }));
    expect(r.decision).toBe("NOT_YET");
  });

  it("NOT_ELIGIBLE when both the history and every animal fail for good", () => {
    const r = assessEligibility(input({ history: { months: 1, deliveries: 10 }, herd: [cow({ sex: "MALE" })] }));
    expect(r.decision).toBe("NOT_ELIGIBLE");
  });

  it("only counts active animals toward the herd size", () => {
    const herd = [...Array.from({ length: 20 }, (_, i) => cow({ id: `a${i}`, tag: `C-${i}` })), cow({ id: "sold", tag: "OLD", status: "SOLD" })];
    expect(assessEligibility(input({ herd })).decision).toBe("ELIGIBLE");
  });

  it("reports the numbers behind each check", () => {
    const r = assessEligibility(input({ history: { months: 2, deliveries: 15 } }));
    expect(r.checks.find((c) => c.reason === "SHORT_HISTORY")).toMatchObject({ passed: false, have: 2, need: 3 });
    expect(r.checks.find((c) => c.reason === "TOO_FEW_DELIVERIES")).toMatchObject({ passed: false, have: 15, need: 20 });
  });
});
