import { DEFAULT_PRICES, DEFAULT_RULES } from "@/lib/grading/default-rules";
import { gradeMilk, parseRules, type Readings } from "@/lib/grading/engine";
import { priceDelivery } from "@/lib/pricing";
import { buildSms } from "@/lib/sms/templates";
import { addDays, daysBetween } from "@/lib/scoring/core";
import { eatDay } from "@/lib/statements/core";
import { CODE_ALPHABET, CODE_LENGTH } from "@/lib/track";
import { COW_NAMES, farmerName } from "./people";

/**
 * Builds a believable year of demo data: farmers of every kind, their animals, deliveries graded by the
 * real grading engine, the whole approval and payment trail, SMS and audit lines.
 * Pure and deterministic (same seed and same "now" give the same data), so it can be tested.
 * The seed script writes the result to the database.
 */

export type PersonaKey = "star" | "steady" | "seasonal" | "irregular" | "poor" | "recent" | "new" | "dormant" | "none";

type Persona = {
  key: PersonaKey;
  /** Days of history, min and max. */
  history: [number, number];
  /** Chance of a delivery on a day the farmer is active. */
  p: number;
  /** Litres on a normal day, min and max (fixed per farmer). */
  litres: [number, number];
  /** Share of the base volume that rises and falls with the seasons (0 to 1). */
  season: number;
  /** Day-to-day noise as a share of the volume. */
  noise: number;
  /** Chance of grade 1, 2, 3, 4. */
  grades: [number, number, number, number];
  /** Stopped delivering this many days ago. */
  stoppedDaysAgo?: number;
  /** How many animals, min and max. */
  herd: [number, number];
  /** Share of animals vaccinated within the last year. */
  vaccinated: number;
  creditConsent: number;
  insuranceConsent: number;
};

const PERSONAS: Record<PersonaKey, Persona> = {
  star: { key: "star", history: [400, 470], p: 0.93, litres: [8, 30], season: 0.22, noise: 0.14, grades: [0.7, 0.24, 0.06, 0], herd: [3, 6], vaccinated: 0.95, creditConsent: 0.9, insuranceConsent: 0.85 },
  steady: { key: "steady", history: [280, 380], p: 0.56, litres: [6, 12], season: 0.34, noise: 0.2, grades: [0.3, 0.36, 0.29, 0.05], herd: [2, 4], vaccinated: 0.7, creditConsent: 0.7, insuranceConsent: 0.6 },
  seasonal: { key: "seasonal", history: [190, 260], p: 0.55, litres: [9, 16], season: 0.6, noise: 0.2, grades: [0.3, 0.4, 0.26, 0.04], herd: [2, 4], vaccinated: 0.5, creditConsent: 0.5, insuranceConsent: 0.45 },
  irregular: { key: "irregular", history: [150, 230], p: 0.24, litres: [6, 12], season: 0.3, noise: 0.3, grades: [0.25, 0.35, 0.34, 0.06], herd: [1, 3], vaccinated: 0.4, creditConsent: 0.4, insuranceConsent: 0.3 },
  poor: { key: "poor", history: [130, 190], p: 0.42, litres: [5, 10], season: 0.35, noise: 0.3, grades: [0.04, 0.14, 0.5, 0.32], herd: [1, 3], vaccinated: 0.15, creditConsent: 0.2, insuranceConsent: 0.15 },
  recent: { key: "recent", history: [70, 95], p: 0.9, litres: [10, 20], season: 0.1, noise: 0.12, grades: [0.5, 0.35, 0.13, 0.02], herd: [2, 4], vaccinated: 0.7, creditConsent: 0.6, insuranceConsent: 0.55 },
  new: { key: "new", history: [6, 16], p: 0.9, litres: [10, 18], season: 0, noise: 0.12, grades: [0.5, 0.35, 0.13, 0.02], herd: [1, 3], vaccinated: 0.6, creditConsent: 0.3, insuranceConsent: 0.3 },
  dormant: { key: "dormant", history: [260, 320], p: 0.85, litres: [10, 18], season: 0.2, noise: 0.15, grades: [0.4, 0.4, 0.17, 0.03], stoppedDaysAgo: 65, herd: [2, 3], vaccinated: 0.3, creditConsent: 0.5, insuranceConsent: 0.4 },
  none: { key: "none", history: [0, 0], p: 0, litres: [0, 0], season: 0, noise: 0, grades: [1, 0, 0, 0], herd: [0, 2], vaccinated: 0.5, creditConsent: 0, insuranceConsent: 0 },
};

/** About 110 farmers: most with a year or more of deliveries, so scores, trends and statements have something real behind them. */
export const DEFAULT_MIX: Record<PersonaKey, number> = { star: 18, steady: 24, seasonal: 12, irregular: 10, poor: 8, recent: 12, new: 10, dormant: 8, none: 8 };
/** A smaller shop. */
export const SMALL_MIX: Record<PersonaKey, number> = { star: 3, steady: 4, seasonal: 2, irregular: 2, poor: 1, recent: 2, new: 2, dormant: 1, none: 1 };

/** Readings that grade as G1..G4 under the default rules, before a little jitter. */
const BASE_READINGS: Record<"G1" | "G2" | "G3" | "G4", Readings> = {
  G1: { temperature: 6.5, alcohol: "negative75", odour: "normal", appearance: "normal", density: 1.031, ph: 6.7, acidity: 0.16, fat: 3.8 },
  G2: { temperature: 7.2, alcohol: "negative72", odour: "normal", appearance: "normal", density: 1.029, ph: 6.5, acidity: 0.19, fat: 3.5 },
  G3: { temperature: 8.1, alcohol: "negative68", odour: "slight", appearance: "normal", density: 1.027, ph: 6.3, acidity: 0.21, fat: 3.3 },
  G4: { temperature: 12, alcohol: "positive68", odour: "slight", appearance: "slight", density: 1.02, ph: 6.0, acidity: 0.26, fat: 3.1 },
};

// ───────────── plan types ─────────────

export type Refs = {
  organizationId: string;
  centerId: string;
  operatorId: string;
  managerId: string;
  bankClientId: string;
  gradingProfileId: string;
  /** Prefix for generated ids, so two demo shops never clash. */
  idPrefix: string;
};

export type DemoFarmer = {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  locale: "sw" | "en";
  payoutChannel: "MOBILE_MONEY" | "BANK_ACCOUNT";
  consentAt: Date | null;
  creditConsentAt: Date | null;
  insuranceConsentAt: Date | null;
  analysisConsentAt: Date | null;
  createdAt: Date;
  persona: PersonaKey;
};
export type DemoAnimal = { id: string; farmerId: string; tag: string; sex: "FEMALE" | "MALE"; breed: string | null; birthDate: Date | null; status: "ACTIVE" | "SOLD" | "DIED"; lastVaccinatedAt: Date | null };
export type DemoDelivery = {
  id: string; number: string; trackingCode: string; farmerId: string; litres: number; temperatureC: number; measurements: unknown; grade: "GRADE_1" | "GRADE_2" | "GRADE_3" | "GRADE_4";
  pricePerLitre: number | null; totalAmount: number | null; status: string; rejectionReason: string | null; approvedById: string | null; approvedAt: Date | null; createdAt: Date;
};
export type DemoEvent = { deliveryId: string; fromStatus: string | null; toStatus: string; actorId: string; note: string | null; createdAt: Date };
export type DemoPayment = { id: string; deliveryId: string; amount: number; channel: "MOBILE_MONEY" | "BANK_ACCOUNT"; status: "PENDING" | "APPROVED" | "PAID" | "FAILED"; bankReference: string | null; failureReason: string | null; sentAt: Date; decidedAt: Date | null; paidAt: Date | null };
export type DemoSms = { id: string; deliveryId: string; toPhone: string; body: string; status: "SENT" | "FAILED"; providerMessageId: string | null; reference: string; error: string | null; createdAt: Date; sentAt: Date | null };
export type DemoApiLog = { method: string; path: string; status: number; ok: boolean; durationMs: number; ip: string; note: string | null; createdAt: Date };
export type DemoAudit = { actorId: string; action: string; entity: string; entityId: string; label: string; meta: unknown; createdAt: Date };

export type DemoPlan = {
  farmers: DemoFarmer[];
  animals: DemoAnimal[];
  deliveries: DemoDelivery[];
  events: DemoEvent[];
  payments: DemoPayment[];
  sms: DemoSms[];
  audits: DemoAudit[];
  apiLogs: DemoApiLog[];
  /** Last number used, so the app continues from here. */
  lastFarmerNumber: number;
  lastDeliveryNumber: number;
};

// ───────────── helpers ─────────────

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const between = (r: Rand, a: number, b: number) => a + (b - a) * r();
const intBetween = (r: Rand, a: number, b: number) => Math.floor(between(r, a, b + 1));
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const normal = (r: Rand) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const round2 = (n: number) => Math.round(n * 100) / 100;
const HOUR = 3_600_000;
const MIN = 60_000;
/** EAT is UTC+3 all year. */
const eatToUtc = (day: string, hours: number) => new Date(Date.parse(`${day}T00:00:00Z`) + (hours - 3) * HOUR);
const dayStart = (day: string) => new Date(`${day}T00:00:00Z`);

function jitter(r: Rand, base: Readings): Readings {
  const out: Readings = { ...base };
  out.temperature = round2((base.temperature as number) + between(r, -0.6, 0.6));
  out.fat = round2((base.fat as number) + between(r, -0.12, 0.12));
  out.density = Math.round(((base.density as number) + between(r, -0.0004, 0.0004)) * 10000) / 10000;
  return out;
}

function drawGrade(r: Rand, g: Persona["grades"]): "G1" | "G2" | "G3" | "G4" {
  const x = r();
  return x < g[0] ? "G1" : x < g[0] + g[1] ? "G2" : x < g[0] + g[1] + g[2] ? "G3" : "G4";
}

export type GenerateOptions = {
  now: Date;
  seed?: number;
  /** How many farmers of each kind. */
  mix?: Partial<Record<PersonaKey, number>>;
  refs: Refs;
  /** Number to continue farmer codes from. */
  farmerStart?: number;
  deliveryStart?: number;
};

const SEASON_PHASE = 0.9; // dry months (July to October) are the low point of the year

export function generateDemo(opts: GenerateOptions): DemoPlan {
  const r = rng(opts.seed ?? 20261130);
  const now = opts.now;
  const today = eatDay(now);
  const refs = opts.refs;
  const rules = parseRules(DEFAULT_RULES);
  const mix = { ...DEFAULT_MIX, ...opts.mix };
  const BANK = `bank:${refs.bankClientId}`;
  const id = (kind: string, n: number) => `${refs.idPrefix}-${kind}-${String(n).padStart(6, "0")}`;

  const farmers: DemoFarmer[] = [];
  const animals: DemoAnimal[] = [];
  const deliveries: DemoDelivery[] = [];
  const events: DemoEvent[] = [];
  const payments: DemoPayment[] = [];
  const sms: DemoSms[] = [];
  const audits: DemoAudit[] = [];
  const apiLogs: DemoApiLog[] = [];

  let farmerNo = (opts.farmerStart ?? 0);
  let deliveryNo = (opts.deliveryStart ?? 0);
  let animalNo = 0;
  let paymentNo = 0;
  let smsNo = 0;
  let nameIdx = 0;

  type Raw = { farmer: DemoFarmer; at: Date; litres: number; readings: Readings; result: ReturnType<typeof gradeMilk> };
  const raws: Raw[] = [];
  const codes = new Set<string>();

  for (const key of Object.keys(PERSONAS) as PersonaKey[]) {
    const P = PERSONAS[key];
    for (let k = 0; k < (mix[key] ?? 0); k++) {
      farmerNo++;
      const historyDays = P.history[1] === 0 ? 0 : intBetween(r, P.history[0], P.history[1]);
      const firstDay = historyDays ? addDays(today, -(historyDays - 1)) : addDays(today, -intBetween(r, 1, 4));
      const f: DemoFarmer = {
        id: id("f", farmerNo),
        code: `FM-${String(farmerNo).padStart(6, "0")}`,
        fullName: farmerName(nameIdx++),
        phone: `2557000${String(farmerNo).padStart(5, "0")}`,
        locale: r() < 0.8 ? "sw" : "en",
        payoutChannel: r() < 0.9 ? "MOBILE_MONEY" : "BANK_ACCOUNT",
        consentAt: r() < 0.95 ? dayStart(firstDay) : null,
        creditConsentAt: r() < P.creditConsent ? dayStart(addDays(firstDay, Math.min(30, historyDays))) : null,
        insuranceConsentAt: r() < P.insuranceConsent ? dayStart(addDays(firstDay, Math.min(45, historyDays))) : null,
        // Chosen from the farmer number, not from the random stream, so every other demo figure stays exactly as it was.
        analysisConsentAt: farmerNo % 10 < 7 ? dayStart(addDays(firstDay, Math.min(20, historyDays))) : null,
        createdAt: dayStart(firstDay),
        persona: key,
      };
      farmers.push(f);

      // animals
      const nAnimals = intBetween(r, P.herd[0], P.herd[1]);
      const used = new Set<string>();
      for (let a = 0; a < nAnimals; a++) {
        let tag = pick(r, COW_NAMES);
        while (used.has(tag)) tag = `${pick(r, COW_NAMES)}-${intBetween(r, 2, 9)}`;
        used.add(tag);
        const kind = r();
        const ageMonths = kind < 0.12 ? intBetween(r, 2, 10) : kind < 0.3 ? intBetween(r, 12, 23) : intBetween(r, 26, 90);
        const sex: "FEMALE" | "MALE" = r() < 0.9 ? "FEMALE" : "MALE";
        const status: DemoAnimal["status"] = r() < 0.07 ? "SOLD" : r() < 0.02 ? "DIED" : "ACTIVE";
        const born = r() < 0.88 ? dayStart(addDays(today, -Math.round(ageMonths * 30.4))) : null;
        const vaccinated = r() < P.vaccinated ? dayStart(addDays(today, -intBetween(r, 20, 330))) : r() < 0.4 ? dayStart(addDays(today, -intBetween(r, 380, 700))) : null;
        animalNo++;
        animals.push({
          id: id("a", animalNo),
          farmerId: f.id,
          tag,
          sex,
          breed: pick(r, ["FRIESIAN", "AYRSHIRE", "JERSEY", "CROSS", "CROSS", "LOCAL", null] as const),
          birthDate: born,
          status,
          lastVaccinatedAt: vaccinated && born && vaccinated < born ? null : vaccinated,
        });
      }

      // deliveries
      if (!historyDays) continue;
      const base = between(r, P.litres[0], P.litres[1]);
      const phase = r() * 0.4;
      // no two farmers of one kind are identical
      const pDay = Math.min(0.99, P.p * between(r, 0.88, 1.06));
      const g: [number, number, number, number] = [P.grades[0] * between(r, 0.8, 1.15), P.grades[1] * between(r, 0.85, 1.15), P.grades[2], P.grades[3]];
      const gSum = g[0] + g[1] + g[2] + g[3];
      const gradeOdds: Persona["grades"] = [g[0] / gSum, g[1] / gSum, g[2] / gSum, g[3] / gSum];
      for (let d = 0; d < historyDays; d++) {
        const day = addDays(firstDay, d);
        if (P.stoppedDaysAgo !== undefined && daysBetween(day, today) < P.stoppedDaysAgo) continue;
        if (r() > pDay) continue;
        const doy = (daysBetween(`${day.slice(0, 4)}-01-01`, day) + 365 * (SEASON_PHASE + phase)) / 365;
        const seasonal = 1 + P.season * Math.sin(2 * Math.PI * doy);
        const litres = round2(Math.max(2, base * seasonal * (1 + P.noise * normal(r))));
        const hour = between(r, 5.5, 9);
        let at = eatToUtc(day, hour);
        if (day === today) {
          const latest = now.getTime() - 10 * MIN;
          if (latest < eatToUtc(day, 5.5).getTime()) continue; // too early in the morning for anyone to have delivered yet
          at = new Date(Math.min(at.getTime(), latest - r() * 2 * HOUR));
          if (at.getTime() < eatToUtc(day, 5.5).getTime()) at = eatToUtc(day, 5.5);
        }
        const target = drawGrade(r, gradeOdds);
        const readings = jitter(r, BASE_READINGS[target]);
        raws.push({ farmer: f, at, litres, readings, result: gradeMilk(rules, readings) });
      }
    }
  }

  // number deliveries in time order, the way the app would have
  raws.sort((a, b) => a.at.getTime() - b.at.getTime() || a.farmer.code.localeCompare(b.farmer.code));

  // The newest deliveries are spread over the stages on purpose, so every screen has something to show.
  const accepted = raws.filter((x) => x.result.accepted);
  const newest = accepted.slice(-24).reverse();
  const forced = new Map<Raw, "PENDING_APPROVAL" | "SENT_TO_BANK" | "BANK_APPROVED" | "FAILED">();
  newest.forEach((x, i) => forced.set(x, i < 8 ? "PENDING_APPROVAL" : i < 13 ? "SENT_TO_BANK" : i < 17 ? "BANK_APPROVED" : i < 20 ? "FAILED" : "PENDING_APPROVAL"));
  // a couple of price rejections by the manager, a week back
  const disputed = new Set(accepted.filter((x) => daysBetween(eatDay(x.at), today) >= 5 && daysBetween(eatDay(x.at), today) <= 40).filter((_, i) => i % 97 === 11).slice(0, 4));

  for (const x of raws) {
    deliveryNo++;
    const number = `DL-${String(deliveryNo).padStart(6, "0")}`;
    const did = id("d", deliveryNo);
    let trackingCode = "";
    do trackingCode = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[Math.floor(r() * CODE_ALPHABET.length)]).join("");
    while (codes.has(trackingCode));
    codes.add(trackingCode);
    const res = x.result;
    const grade = res.grade as DemoDelivery["grade"];
    const t0 = x.at.getTime();
    const cap = (ms: number) => new Date(Math.min(ms, now.getTime()));
    const ev = (from: string | null, to: string, actor: string, at: Date, note: string | null = null) => events.push({ deliveryId: did, fromStatus: from, toStatus: to, actorId: actor, note, createdAt: at });
    const aud = (action: string, actor: string, at: Date, change?: [string, string]) =>
      audits.push({ actorId: actor, action, entity: "Delivery", entityId: did, label: number, meta: change ? { status: { old: change[0], new: change[1] } } : null, createdAt: at });

    const measurements = { readings: x.readings, assessment: res.assessment, limiting: res.limiting };
    const price = res.accepted ? DEFAULT_PRICES[res.grade as "GRADE_1" | "GRADE_2" | "GRADE_3"] : null;
    const total = price === null ? null : priceDelivery(x.litres, price);
    const base: DemoDelivery = {
      id: did, number, trackingCode, farmerId: x.farmer.id, litres: x.litres, temperatureC: x.readings.temperature as number, measurements, grade,
      pricePerLitre: price, totalAmount: total, status: "GRADED", rejectionReason: null, approvedById: null, approvedAt: null, createdAt: x.at,
    };
    ev(null, "GRADED", refs.operatorId, x.at);
    const recent = daysBetween(eatDay(x.at), today) <= 14;
    if (recent) aud("CREATE", refs.operatorId, x.at);

    if (!res.accepted) {
      ev("GRADED", "REJECTED", "system", x.at, "grade4");
      deliveries.push({ ...base, status: "REJECTED", rejectionReason: "grade4" });
      continue;
    }
    ev("GRADED", "PENDING_APPROVAL", "system", x.at);

    const force = forced.get(x);
    const lag = (lo: number, hi: number) => between(r, lo, hi) * HOUR;
    const tApprove = t0 + lag(0.5, 7);
    const approveAt = cap(tApprove);

    if (force === "PENDING_APPROVAL" || (!force && tApprove > now.getTime())) {
      deliveries.push({ ...base, status: "PENDING_APPROVAL" });
      continue;
    }
    if (disputed.has(x)) {
      ev("PENDING_APPROVAL", "REJECTED", refs.managerId, approveAt, "Price dispute: the farmer asked to re-test the milk");
      aud("REJECT", refs.managerId, approveAt, ["PENDING_APPROVAL", "REJECTED"]);
      deliveries.push({ ...base, status: "REJECTED", rejectionReason: "price_dispute" });
      continue;
    }

    ev("PENDING_APPROVAL", "APPROVED", refs.managerId, approveAt);
    if (recent) aud("APPROVE", refs.managerId, approveAt, ["PENDING_APPROVAL", "APPROVED"]);
    const approved = { ...base, approvedById: refs.managerId, approvedAt: approveAt };
    const sentAt = cap(approveAt.getTime() + MIN);
    ev("APPROVED", "SENT_TO_BANK", "system", sentAt);
    if (recent) aud("SEND_TO_BANK", "system", sentAt, ["APPROVED", "SENT_TO_BANK"]);

    paymentNo++;
    const pay: DemoPayment = { id: id("p", paymentNo), deliveryId: did, amount: total as number, channel: x.farmer.payoutChannel, status: "PENDING", bankReference: null, failureReason: null, sentAt, decidedAt: null, paidAt: null };

    const tBank = sentAt.getTime() + lag(0.4, 16);
    if (force === "SENT_TO_BANK" || (!force && tBank > now.getTime())) {
      deliveries.push({ ...approved, status: "SENT_TO_BANK" });
      payments.push(pay);
      continue;
    }
    const failsEarly = force === "FAILED" || (!force && r() < 0.003);
    if (failsEarly) {
      const failAt = cap(sentAt.getTime() + lag(0.5, 5));
      ev("SENT_TO_BANK", "FAILED", BANK, failAt, "Mobile wallet could not be reached");
      if (recent) aud("BANK_FAIL", BANK, failAt, ["SENT_TO_BANK", "FAILED"]);
      deliveries.push({ ...approved, status: "FAILED" });
      payments.push({ ...pay, status: "FAILED", failureReason: "Mobile wallet could not be reached", decidedAt: failAt });
      continue;
    }
    const bankAt = cap(tBank);
    ev("SENT_TO_BANK", "BANK_APPROVED", BANK, bankAt);
    if (recent) aud("BANK_APPROVE", BANK, bankAt, ["SENT_TO_BANK", "BANK_APPROVED"]);
    const tPaid = bankAt.getTime() + lag(0.2, 6);
    if (force === "BANK_APPROVED" || (!force && tPaid > now.getTime())) {
      deliveries.push({ ...approved, status: "BANK_APPROVED" });
      payments.push({ ...pay, status: "APPROVED", decidedAt: bankAt });
      continue;
    }
    const paidAt = cap(tPaid);
    ev("BANK_APPROVED", "PAID", BANK, paidAt);
    if (recent) aud("BANK_PAID", BANK, paidAt, ["BANK_APPROVED", "PAID"]);
    const ref = `TXN${String(deliveryNo).padStart(6, "0")}${Math.floor(r() * 9000 + 1000)}`;
    deliveries.push({ ...approved, status: "PAID" });
    payments.push({ ...pay, status: "PAID", decidedAt: bankAt, paidAt, bankReference: ref });

    // texts for the last three weeks
    if (daysBetween(eatDay(x.at), today) <= 21) {
      smsNo++;
      const failed = smsNo % 23 === 0;
      sms.push({
        id: id("s", smsNo), deliveryId: did, toPhone: x.farmer.phone,
        body: buildSms("paid", x.farmer.locale, { number, litres: x.litres, pricePerLitre: price, total: total as number, bankReference: ref, trackingCode }),
        status: failed ? "FAILED" : "SENT", providerMessageId: failed ? null : `demo-${smsNo}`, reference: number,
        error: failed ? "Number not reachable" : null, createdAt: paidAt, sentAt: failed ? null : new Date(paidAt.getTime() + 4000),
      });
    }
  }

  // what the bank's system did in the last three weeks
  const log = (method: string, path: string, status: number, at: Date, note: string | null = null) =>
    apiLogs.push({ method, path, status, ok: status < 400, durationMs: intBetween(r, 35, 240), ip: "203.0.113.10", note, createdAt: new Date(Math.min(at.getTime(), now.getTime())) });
  for (const p of payments) {
    if (daysBetween(eatDay(p.sentAt), today) > 21) continue;
    log("GET", "/api/v1/payment-requests", 200, new Date(p.sentAt.getTime() + 2 * MIN));
    if (p.decidedAt && p.status !== "FAILED") log("POST", `/api/v1/payment-requests/${p.id}/approve`, 200, p.decidedAt);
    if (p.paidAt) log("POST", `/api/v1/payment-requests/${p.id}/paid`, 200, p.paidAt);
    if (p.status === "FAILED" && p.decidedAt) log("POST", `/api/v1/payment-requests/${p.id}/fail`, 200, p.decidedAt);
  }
  for (let i = 0; i < 6; i++) log("GET", "/api/v1/payment-requests", 401, new Date(now.getTime() - (i * 3 + 1) * 24 * HOUR), "invalid_key");
  log("GET", "/api/v1/payment-requests", 429, new Date(now.getTime() - 40 * HOUR), "rate_limited");
  apiLogs.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  // farmers and animals are logged when they were added
  for (const f of farmers) audits.push({ actorId: refs.operatorId, action: "CREATE", entity: "Farmer", entityId: f.id, label: f.code, meta: null, createdAt: f.createdAt });
  audits.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  return { farmers, animals, deliveries, events, payments, sms, audits, apiLogs, lastFarmerNumber: farmerNo, lastDeliveryNumber: deliveryNo };
}
