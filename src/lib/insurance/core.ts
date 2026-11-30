import { ageMonths, vaccinationState, type AnimalView } from "@/lib/herd/core";

/**
 * Insurance eligibility rules. Pure functions, no database.
 *
 * This says whether a farmer and their animals meet the rules of an insurance product, and why not.
 * It is NOT an insurance decision: the insurer underwrites, sets the premium and pays claims. The
 * rules are plain and explainable, never a model: there is no claims history to learn from.
 */

export type InsuranceProduct = {
  code: string;
  /** Which animals the product covers. */
  covers: "FEMALE" | "ANY";
  minAnimalMonths: number;
  maxAnimalMonths: number;
  /** How many animals must qualify, and the most animals the product accepts for one farmer. */
  minAnimals: number;
  maxAnimals: number;
  /** Delivery history needed on the platform. */
  minHistoryMonths: number;
  minDeliveries: number;
};

/** PLACEHOLDERS. Replace with the partner insurer's own rules before any real use. */
export const PRODUCTS: Record<string, InsuranceProduct> = {
  DAIRY_COW_STANDARD: {
    code: "DAIRY_COW_STANDARD",
    covers: "FEMALE",
    minAnimalMonths: 12,
    maxAnimalMonths: 96,
    minAnimals: 1,
    maxAnimals: 20,
    minHistoryMonths: 3,
    minDeliveries: 20,
  },
};
export const DEFAULT_PRODUCT = PRODUCTS.DAIRY_COW_STANDARD;

export type AnimalReason = "NOT_ACTIVE" | "WRONG_SEX" | "AGE_UNKNOWN" | "TOO_YOUNG" | "TOO_OLD" | "VACCINATION_NOT_CURRENT" | "VACCINATION_NOT_RECORDED";
export type Reason = "CONSENT_MISSING" | "SHORT_HISTORY" | "TOO_FEW_DELIVERIES" | "NO_ELIGIBLE_ANIMALS" | "HERD_TOO_LARGE";
export type Decision = "ELIGIBLE" | "REVIEW" | "NOT_YET" | "NOT_ELIGIBLE";

/** Gaps that completing the records can close. Everything else is a fact about the animal. */
const FIXABLE: ReadonlySet<AnimalReason> = new Set(["AGE_UNKNOWN", "VACCINATION_NOT_RECORDED"]);

export type AnimalResult = { id: string; tag: string; eligible: boolean; reasons: AnimalReason[] };
export type Check = { reason: Reason; passed: boolean; have: number; need: number };

export type Eligibility = {
  asOf: string;
  product: string;
  decision: Decision;
  checks: Check[];
  /** Reasons of the checks that failed, in a stable order. */
  reasons: Reason[];
  animals: AnimalResult[];
  eligibleCount: number;
  /** Animals that would qualify once missing birth dates or vaccination records are added. */
  fixableCount: number;
};

export type EligibilityInput = {
  /** The farmer agreed to share herd and delivery data with insurers. */
  consent: boolean;
  history: { months: number; deliveries: number };
  herd: AnimalView[];
  asOf: string;
};

export function assessAnimal(a: AnimalView, p: InsuranceProduct, asOf: string): AnimalResult {
  const reasons: AnimalReason[] = [];
  if (a.status !== "ACTIVE") {
    reasons.push("NOT_ACTIVE");
  } else {
    if (p.covers === "FEMALE" && a.sex !== "FEMALE") reasons.push("WRONG_SEX");
    const m = ageMonths(a.birthDate, asOf);
    if (m === null) reasons.push("AGE_UNKNOWN");
    else if (m < p.minAnimalMonths) reasons.push("TOO_YOUNG");
    else if (m > p.maxAnimalMonths) reasons.push("TOO_OLD");
    const v = vaccinationState(a, asOf);
    if (v === "never") reasons.push("VACCINATION_NOT_RECORDED");
    else if (v === "overdue") reasons.push("VACCINATION_NOT_CURRENT");
  }
  return { id: a.id, tag: a.tag, eligible: reasons.length === 0, reasons };
}

export function assessEligibility(input: EligibilityInput, product: InsuranceProduct = DEFAULT_PRODUCT): Eligibility {
  const animals = input.herd.map((a) => assessAnimal(a, product, input.asOf));
  const eligibleCount = animals.filter((a) => a.eligible).length;
  const fixableCount = animals.filter((a) => !a.eligible && a.reasons.every((r) => FIXABLE.has(r))).length;
  const activeCount = input.herd.filter((a) => a.status === "ACTIVE").length;

  const checks: Check[] = [
    { reason: "CONSENT_MISSING", passed: input.consent, have: input.consent ? 1 : 0, need: 1 },
    { reason: "SHORT_HISTORY", passed: input.history.months >= product.minHistoryMonths, have: input.history.months, need: product.minHistoryMonths },
    { reason: "TOO_FEW_DELIVERIES", passed: input.history.deliveries >= product.minDeliveries, have: input.history.deliveries, need: product.minDeliveries },
    { reason: "NO_ELIGIBLE_ANIMALS", passed: eligibleCount >= product.minAnimals, have: eligibleCount, need: product.minAnimals },
    { reason: "HERD_TOO_LARGE", passed: activeCount <= product.maxAnimals, have: activeCount, need: product.maxAnimals },
  ];
  const failed = checks.filter((c) => !c.passed);
  const failedReasons = failed.map((c) => c.reason);

  const historyOk = !failedReasons.includes("SHORT_HISTORY") && !failedReasons.includes("TOO_FEW_DELIVERIES");
  const animalsOk = !failedReasons.includes("NO_ELIGIBLE_ANIMALS");
  const couldQualify = eligibleCount + fixableCount >= product.minAnimals;

  let decision: Decision;
  if (!input.consent || failedReasons.includes("HERD_TOO_LARGE")) decision = "NOT_ELIGIBLE";
  else if (historyOk && animalsOk) decision = "ELIGIBLE";
  else if (!historyOk && (animalsOk || couldQualify)) decision = "NOT_YET"; // time fixes it
  else if (historyOk && couldQualify) decision = "REVIEW"; // completing the records fixes it
  else decision = "NOT_ELIGIBLE";

  return {
    asOf: input.asOf,
    product: product.code,
    decision,
    checks,
    reasons: failedReasons,
    animals,
    eligibleCount,
    fixableCount,
  };
}
