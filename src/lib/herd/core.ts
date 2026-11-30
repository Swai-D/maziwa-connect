/** Herd facts, as plain data. No database. Used by the farmer page now and by insurance eligibility next. */

export const BREEDS = ["FRIESIAN", "AYRSHIRE", "JERSEY", "CROSS", "LOCAL", "OTHER"] as const;
export type Breed = (typeof BREEDS)[number];
export const SEXES = ["FEMALE", "MALE"] as const;
export const STATUSES = ["ACTIVE", "SOLD", "DIED"] as const;

export type AnimalView = {
  id: string;
  tag: string;
  sex: (typeof SEXES)[number];
  breed: string | null;
  /** YYYY-MM-DD */
  birthDate: string | null;
  status: (typeof STATUSES)[number];
  /** YYYY-MM-DD */
  lastVaccinatedAt: string | null;
};

/** Vaccinated within this many days counts as current. */
export const VACCINATION_VALID_DAYS = 365;
/** A female this old (months) is counted as a breeding female. */
export const BREEDING_AGE_MONTHS = 24;

const DAY_MS = 86_400_000;
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`);
const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY_MS);

/** Whole months from birth to asOf, or null when the birth date is unknown or in the future. */
export function ageMonths(birthDate: string | null, asOf: string): number | null {
  if (!birthDate || birthDate > asOf) return null;
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ay, am, ad] = asOf.split("-").map(Number);
  return (ay - by) * 12 + (am - bm) - (ad < bd ? 1 : 0);
}

export type VaccinationState = "current" | "overdue" | "never";

export function vaccinationState(a: Pick<AnimalView, "lastVaccinatedAt">, asOf: string): VaccinationState {
  if (!a.lastVaccinatedAt) return "never";
  return daysBetween(a.lastVaccinatedAt, asOf) <= VACCINATION_VALID_DAYS ? "current" : "overdue";
}

export type HerdSummary = {
  active: number;
  activeFemales: number;
  breedingFemales: number;
  /** Active animals with no birth date. */
  unknownAge: number;
  vaccinatedCurrent: number;
  /** Share of active animals vaccinated within the last year, or null with no active animals. */
  vaccinatedShare: number | null;
  sold: number;
  died: number;
};

export function summarizeHerd(animals: AnimalView[], asOf: string): HerdSummary {
  const active = animals.filter((a) => a.status === "ACTIVE");
  const females = active.filter((a) => a.sex === "FEMALE");
  const current = active.filter((a) => vaccinationState(a, asOf) === "current").length;
  return {
    active: active.length,
    activeFemales: females.length,
    breedingFemales: females.filter((a) => (ageMonths(a.birthDate, asOf) ?? -1) >= BREEDING_AGE_MONTHS).length,
    unknownAge: active.filter((a) => a.birthDate === null).length,
    vaccinatedCurrent: current,
    vaccinatedShare: active.length ? Math.round((current / active.length) * 1000) / 1000 : null,
    sold: animals.filter((a) => a.status === "SOLD").length,
    died: animals.filter((a) => a.status === "DIED").length,
  };
}
