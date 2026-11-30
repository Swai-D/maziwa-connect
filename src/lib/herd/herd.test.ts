import { describe, expect, it } from "vitest";
import { ageMonths, summarizeHerd, vaccinationState, type AnimalView } from "./core";
import { validateAnimal } from "./schema";

const TODAY = "2026-11-30";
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

describe("ageMonths", () => {
  it("counts whole months", () => {
    expect(ageMonths("2024-11-30", TODAY)).toBe(24);
    expect(ageMonths("2024-12-01", TODAY)).toBe(23);
    expect(ageMonths("2026-11-30", TODAY)).toBe(0);
  });
  it("is null when unknown or in the future", () => {
    expect(ageMonths(null, TODAY)).toBeNull();
    expect(ageMonths("2027-01-01", TODAY)).toBeNull();
  });
});

describe("vaccinationState", () => {
  it("is current for a year, then overdue, and never when not recorded", () => {
    expect(vaccinationState({ lastVaccinatedAt: "2025-11-30" }, TODAY)).toBe("current");
    expect(vaccinationState({ lastVaccinatedAt: "2025-11-29" }, TODAY)).toBe("overdue");
    expect(vaccinationState({ lastVaccinatedAt: null }, TODAY)).toBe("never");
  });
});

describe("summarizeHerd", () => {
  it("counts only active animals and the vaccinated share among them", () => {
    const s = summarizeHerd(
      [
        cow({ id: "1" }),
        cow({ id: "2", lastVaccinatedAt: null }),
        cow({ id: "3", sex: "MALE", birthDate: null }),
        cow({ id: "4", status: "SOLD" }),
        cow({ id: "5", status: "DIED", lastVaccinatedAt: null }),
      ],
      TODAY,
    );
    expect(s).toMatchObject({ active: 3, activeFemales: 2, breedingFemales: 2, unknownAge: 1, vaccinatedCurrent: 2, sold: 1, died: 1 });
    expect(s.vaccinatedShare).toBeCloseTo(0.667, 3);
  });
  it("does not call a heifer or an animal of unknown age a breeding female", () => {
    const s = summarizeHerd([cow({ birthDate: "2025-06-01" }), cow({ id: "2", birthDate: null })], TODAY);
    expect(s.breedingFemales).toBe(0);
  });
  it("has no vaccinated share for an empty herd", () => {
    expect(summarizeHerd([], TODAY).vaccinatedShare).toBeNull();
    expect(summarizeHerd([cow({ status: "SOLD" })], TODAY).vaccinatedShare).toBeNull();
  });
});

describe("validateAnimal", () => {
  const good = { farmerId: "f1", tag: "  COW   7 ", sex: "FEMALE", breed: "friesian", birthDate: "2022-03-15", status: "ACTIVE", lastVaccinatedAt: "2026-08-01" };

  it("cleans a good form", () => {
    expect(validateAnimal(good, TODAY)).toMatchObject({ ok: true, farmerId: "f1", data: { tag: "COW 7", breed: "FRIESIAN", birthDate: "2022-03-15", lastVaccinatedAt: "2026-08-01" } });
  });
  it("accepts blank dates and an unknown breed", () => {
    expect(validateAnimal({ ...good, breed: "", birthDate: "", lastVaccinatedAt: null }, TODAY)).toMatchObject({ ok: true, data: { breed: null, birthDate: null, lastVaccinatedAt: null } });
    expect(validateAnimal({ ...good, breed: "dragon" }, TODAY)).toMatchObject({ ok: true, data: { breed: null } });
  });
  it("rejects bad tags", () => {
    for (const tag of ["", " ", "-x", "a".repeat(21), "<script>"]) expect(validateAnimal({ ...good, tag }, TODAY), tag).toMatchObject({ ok: false, fields: { tag: "herd.err.tag" } });
  });
  it("rejects impossible, future and too-old dates", () => {
    for (const birthDate of ["2026-02-30", "31/12/2020", "2027-01-01", "1990-01-01"]) expect(validateAnimal({ ...good, birthDate }, TODAY), birthDate).toMatchObject({ ok: false, fields: { birthDate: "herd.err.birthDate" } });
  });
  it("rejects a vaccination in the future or before the birth", () => {
    expect(validateAnimal({ ...good, lastVaccinatedAt: "2026-12-05" }, TODAY)).toMatchObject({ ok: false, fields: { lastVaccinatedAt: "herd.err.vaccDate" } });
    expect(validateAnimal({ ...good, lastVaccinatedAt: "2021-01-01" }, TODAY)).toMatchObject({ ok: false, fields: { lastVaccinatedAt: "herd.err.vaccDate" } });
  });
  it("rejects junk and unknown sexes or statuses", () => {
    expect(validateAnimal(null, TODAY)).toMatchObject({ ok: false, error: "herd.err.server" });
    expect(validateAnimal({ ...good, sex: "OTHER" }, TODAY)).toMatchObject({ ok: false });
    expect(validateAnimal({ ...good, status: "LOST" }, TODAY)).toMatchObject({ ok: false });
  });
});
