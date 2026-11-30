import { eatDay } from "@/lib/statements/core";

/**
 * Credit-readiness scorecard. Pure functions, no database.
 *
 * It describes how regular, stable and good a farmer's milk deliveries are. It is NOT a lending
 * decision and NOT a prediction of repayment: there is no repayment history yet. Every number
 * below is a transparent rule that a bank can read, question and change. See docs/SCORING.md.
 */

export type DeliveryInput = {
  /** Delivery day, YYYY-MM-DD in East Africa time. */
  date: string;
  litres: number;
  /** GRADE_1 .. GRADE_4, or null if not graded. */
  grade: string | null;
  /** Approved amount in TZS, null until a price is approved. */
  total: number | null;
  status: string;
};

export type ComponentKey = "tenure" | "regularity" | "stability" | "quality" | "income";
export type Level = "strong" | "fair" | "weak" | "unknown";
export type Band = "A" | "B" | "C" | "D";
export type Confidence = "NONE" | "LOW" | "MEDIUM" | "HIGH";
export type ScoreStatus = "NO_DATA" | "INSUFFICIENT_HISTORY" | "SCORED";
/** Reason codes banks and screens use for the weak parts of a profile. */
export type ConcernCode = "SHORT_HISTORY" | "IRREGULAR_DELIVERIES" | "UNSTABLE_VOLUME" | "NEEDS_MORE_MONTHS" | "LOW_QUALITY_SHARE" | "LOW_INCOME";

export type ScoreConfig = {
  weights: Record<ComponentKey, number>;
  tenureFullMonths: number;
  windowDays: number;
  /** Delivering on this share of days in the window earns full regularity points. */
  regularityFullRatio: number;
  stability: { months: number; minMonths: number; cvFull: number; cvZero: number };
  /** This share of litres in grade 1 or 2 earns full quality points. */
  qualityFullShare: number;
  /** Monthly approved income (TZS) that earns zero and full income points. PLACEHOLDERS: calibrate with banks. */
  income: { zero: number; full: number; months: number };
  /** Share of conservative monthly income a loan repayment may take. PLACEHOLDER: banks apply their own policy. */
  deductionShare: number;
  defaultTermMonths: number;
  minDeliveries: number;
  minHistoryDays: number;
  bands: { A: number; B: number; C: number };
};

export const DEFAULT_CONFIG: ScoreConfig = {
  weights: { tenure: 20, regularity: 25, stability: 25, quality: 20, income: 10 },
  tenureFullMonths: 12,
  windowDays: 90,
  regularityFullRatio: 0.7,
  stability: { months: 6, minMonths: 3, cvFull: 0.15, cvZero: 0.6 },
  qualityFullShare: 0.9,
  income: { zero: 40_000, full: 400_000, months: 3 },
  deductionShare: 0.3,
  defaultTermMonths: 12,
  minDeliveries: 20,
  minHistoryDays: 30,
  bands: { A: 80, B: 65, C: 50 },
};

export type Component = {
  key: ComponentKey;
  points: number;
  max: number;
  level: Level;
  /** The measured value: months, share of days, variation, share of litres, TZS per month. Null if it could not be measured. */
  value: number | null;
};

export type Affordability = {
  termMonths: number;
  /** Lower of the last 3 and last 6 full months' average approved income. Null with fewer than 3 full months. */
  conservativeMonthlyIncome: number | null;
  maxMonthlyDeduction: number | null;
  /** maxMonthlyDeduction x term, before any interest or fees. Indicative only. */
  indicativeCeiling: number | null;
};

export type ScoreResult = {
  asOf: string;
  status: ScoreStatus;
  score: number | null;
  band: Band | null;
  confidence: Confidence;
  history: { firstDelivery: string | null; months: number; deliveries: number };
  components: Component[];
  concerns: ConcernCode[];
  affordability: Affordability;
};

export type ScoreOptions = {
  /** When only recent rows are loaded: the farmer's real first delivery day. */
  firstDelivery?: string;
  /** When only recent rows are loaded: the farmer's real number of counted deliveries. */
  totalDeliveries?: number;
  termMonths?: number;
};

// ───────────── date helpers (days and months as plain strings) ─────────────

const DAY_MS = 86_400_000;
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY_MS);
export const addDays = (d: string, n: number) => new Date(utc(d) + n * DAY_MS).toISOString().slice(0, 10);
const monthOf = (d: string) => d.slice(0, 7);
const nextMonth = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
};

/** Delivery day for a stored timestamp (East Africa time). */
export const dayOf = (d: Date) => eatDay(d);

// Same meaning as the farmer statements: rejected and draft deliveries never count; income needs an approved price.
const NOT_COUNTED = new Set(["DRAFT", "REJECTED"]);
const PRICE_APPROVED = new Set(["APPROVED", "SENT_TO_BANK", "BANK_APPROVED", "PAID", "FAILED"]);

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const level = (points: number, max: number): Level => (points >= 0.75 * max ? "strong" : points >= 0.4 * max ? "fair" : "weak");

/** Whole calendar months before the month of `asOf`, starting after the first (usually partial) month. */
function fullMonths(first: string, asOf: string): string[] {
  const start = first.endsWith("-01") ? monthOf(first) : nextMonth(monthOf(first));
  const end = monthOf(asOf); // the month in progress is not complete
  const out: string[] = [];
  for (let m = start; m < end; m = nextMonth(m)) out.push(m);
  return out;
}

export function computeScore(rows: DeliveryInput[], asOf: string = eatDay(new Date()), opts: ScoreOptions = {}, cfg: ScoreConfig = DEFAULT_CONFIG): ScoreResult {
  const termMonths = opts.termMonths ?? cfg.defaultTermMonths;
  const counted = rows.filter((r) => !NOT_COUNTED.has(r.status) && r.date <= asOf && Number.isFinite(r.litres) && r.litres >= 0);

  const empty: ScoreResult = {
    asOf,
    status: "NO_DATA",
    score: null,
    band: null,
    confidence: "NONE",
    history: { firstDelivery: null, months: 0, deliveries: 0 },
    components: [],
    concerns: [],
    affordability: { termMonths, conservativeMonthlyIncome: null, maxMonthlyDeduction: null, indicativeCeiling: null },
  };
  if (!counted.length) return empty;

  const firstSeen = counted.reduce((m, r) => (r.date < m ? r.date : m), counted[0].date);
  const first = opts.firstDelivery && opts.firstDelivery < firstSeen ? opts.firstDelivery : firstSeen;
  const deliveries = Math.max(counted.length, opts.totalDeliveries ?? 0);
  const historyDays = daysBetween(first, asOf) + 1;
  const historyMonths = historyDays / 30.44;
  const W = cfg.weights;

  // Window of the most recent days that the farmer was already delivering.
  const windowStart = [addDays(asOf, -(cfg.windowDays - 1)), first].reduce((a, b) => (a > b ? a : b));
  const windowDays = daysBetween(windowStart, asOf) + 1;
  const inWindow = counted.filter((r) => r.date >= windowStart);

  // 1. Tenure
  const tenurePts = W.tenure * clamp01(historyMonths / cfg.tenureFullMonths);

  // 2. Regularity: days with a delivery, out of the days since the window start. Short windows are scaled down.
  const activeDays = new Set(inWindow.map((r) => r.date)).size;
  const ratio = activeDays / windowDays;
  const regularityPts = W.regularity * clamp01(ratio / cfg.regularityFullRatio) * clamp01(windowDays / 30);

  // Monthly litres and income over whole months (months with no deliveries count as zero).
  const months = fullMonths(first, asOf);
  const litresBy = new Map<string, number>();
  const incomeBy = new Map<string, number>();
  for (const r of counted) {
    const m = monthOf(r.date);
    litresBy.set(m, (litresBy.get(m) ?? 0) + r.litres);
    if (PRICE_APPROVED.has(r.status) && r.total !== null) incomeBy.set(m, (incomeBy.get(m) ?? 0) + r.total);
  }
  const monthly = (by: Map<string, number>, list: string[]) => list.map((m) => by.get(m) ?? 0);

  // 3. Stability: how much monthly litres vary (coefficient of variation).
  const stabMonths = months.slice(-cfg.stability.months);
  let stabilityPts = 0;
  let cv: number | null = null;
  let stabilityKnown = false;
  if (stabMonths.length >= cfg.stability.minMonths) {
    const xs = monthly(litresBy, stabMonths);
    const avg = mean(xs);
    if (avg > 0) {
      const sd = Math.sqrt(mean(xs.map((x) => (x - avg) ** 2)));
      cv = sd / avg;
      stabilityPts = W.stability * clamp01((cfg.stability.cvZero - cv) / (cfg.stability.cvZero - cfg.stability.cvFull));
      stabilityKnown = true;
    }
  }

  // 4. Quality: share of graded litres in grade 1 or 2 over the window.
  const graded = inWindow.filter((r) => r.grade !== null);
  const gradedLitres = graded.reduce((s, r) => s + r.litres, 0);
  const goodLitres = graded.filter((r) => r.grade === "GRADE_1" || r.grade === "GRADE_2").reduce((s, r) => s + r.litres, 0);
  const goodShare = gradedLitres > 0 ? goodLitres / gradedLitres : null;
  const qualityPts = goodShare === null ? 0 : W.quality * clamp01(goodShare / cfg.qualityFullShare);

  // 5. Income: average approved income of the last whole months.
  const incMonths = months.slice(-cfg.income.months);
  const inc3 = incMonths.length ? mean(monthly(incomeBy, incMonths)) : null;
  const incomePts = inc3 === null ? 0 : W.income * clamp01((inc3 - cfg.income.zero) / (cfg.income.full - cfg.income.zero));

  const components: Component[] = [
    { key: "tenure", points: round1(tenurePts), max: W.tenure, level: level(tenurePts, W.tenure), value: round1(historyMonths) },
    { key: "regularity", points: round1(regularityPts), max: W.regularity, level: level(regularityPts, W.regularity), value: Math.round(ratio * 1000) / 1000 },
    { key: "stability", points: round1(stabilityPts), max: W.stability, level: stabilityKnown ? level(stabilityPts, W.stability) : "unknown", value: cv === null ? null : Math.round(cv * 1000) / 1000 },
    { key: "quality", points: round1(qualityPts), max: W.quality, level: goodShare === null ? "unknown" : level(qualityPts, W.quality), value: goodShare === null ? null : Math.round(goodShare * 1000) / 1000 },
    { key: "income", points: round1(incomePts), max: W.income, level: inc3 === null ? "unknown" : level(incomePts, W.income), value: inc3 === null ? null : Math.round(inc3) },
  ];

  const total = Math.round(tenurePts + regularityPts + stabilityPts + qualityPts + incomePts);
  const insufficient = deliveries < cfg.minDeliveries || historyDays < cfg.minHistoryDays;

  const concerns: ConcernCode[] = [];
  const byKey = Object.fromEntries(components.map((c) => [c.key, c])) as Record<ComponentKey, Component>;
  if (byKey.tenure.level === "weak" || insufficient) concerns.push("SHORT_HISTORY");
  if (byKey.regularity.level === "weak") concerns.push("IRREGULAR_DELIVERIES");
  if (!stabilityKnown) concerns.push("NEEDS_MORE_MONTHS");
  else if (byKey.stability.level === "weak") concerns.push("UNSTABLE_VOLUME");
  if (byKey.quality.level === "weak") concerns.push("LOW_QUALITY_SHARE");
  if (byKey.income.level === "weak") concerns.push("LOW_INCOME");

  const confidence: Confidence = insufficient || historyMonths < 3 ? "LOW" : historyMonths < 6 ? "MEDIUM" : "HIGH";
  const band: Band | null = insufficient ? null : total >= cfg.bands.A ? "A" : total >= cfg.bands.B ? "B" : total >= cfg.bands.C ? "C" : "D";

  // Affordability: only with 3 whole months of approved income, and on the cautious side of the averages.
  let conservative: number | null = null;
  if (months.length >= 3) {
    const avg3 = mean(monthly(incomeBy, months.slice(-3)));
    const avg6 = mean(monthly(incomeBy, months.slice(-6)));
    conservative = Math.min(avg3, avg6);
  }
  const maxDeduction = conservative === null ? null : Math.round(conservative * cfg.deductionShare);

  return {
    asOf,
    status: insufficient ? "INSUFFICIENT_HISTORY" : "SCORED",
    score: total,
    band,
    confidence,
    history: { firstDelivery: first, months: round1(historyMonths), deliveries },
    components,
    concerns,
    affordability: {
      termMonths,
      conservativeMonthlyIncome: conservative === null ? null : Math.round(conservative),
      maxMonthlyDeduction: maxDeduction,
      indicativeCeiling: maxDeduction === null ? null : maxDeduction * termMonths,
    },
  };
}

export type LoanCheck =
  | { assessable: false; reason: "NEEDS_HISTORY" }
  | { assessable: true; monthlyRepayment: number; shareOfIncome: number; affordable: boolean };

/** Would repaying `amount` over `termMonths` (no interest) fit inside the deduction capacity? Indicative only. */
export function assessLoan(a: Affordability, loan: { amount: number; termMonths: number }): LoanCheck {
  if (a.conservativeMonthlyIncome === null || a.maxMonthlyDeduction === null || a.conservativeMonthlyIncome <= 0) return { assessable: false, reason: "NEEDS_HISTORY" };
  const monthly = loan.amount / loan.termMonths;
  return {
    assessable: true,
    monthlyRepayment: Math.round(monthly),
    shareOfIncome: Math.round((monthly / a.conservativeMonthlyIncome) * 1000) / 1000,
    affordable: monthly <= a.maxMonthlyDeduction,
  };
}
