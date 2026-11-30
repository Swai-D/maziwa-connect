import { db, type Tx } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { apiError, type ApiResult, type BankClientCtx } from "@/lib/bank/service";
import { assessLoan, DEFAULT_CONFIG, type Component, type ScoreResult } from "./core";
import { scoreFarmers } from "./queries";

/** The bank-facing credit-profile API logic. Only farmers who gave the separate credit-profile consent are ever visible. */

const VALUE_UNIT: Record<Component["key"], string> = {
  tenure: "months",
  regularity: "share_of_days",
  stability: "coefficient_of_variation",
  quality: "share_of_litres_grade_1_or_2",
  income: "TZS_per_month",
};

const DISCLAIMER =
  "A description of delivery regularity, stability and quality. It is not a prediction of repayment and not a lending decision; the bank applies its own policy.";

function summary(code: string, name: string, r: ScoreResult) {
  return {
    farmer_code: code,
    name,
    as_of: r.asOf,
    status: r.status,
    score: r.score,
    band: r.band,
    confidence: r.confidence,
    history_months: r.history.months,
    deliveries: r.history.deliveries,
    concerns: r.concerns,
  };
}

export async function listCreditProfiles(client: BankClientCtx, q: { limit?: string | null; cursor?: string | null }): Promise<ApiResult> {
  const n = q.limit === null || q.limit === undefined || q.limit === "" ? 25 : Number(q.limit);
  if (!Number.isInteger(n) || n < 1 || n > 50) return apiError(400, "invalid_limit", "limit must be a whole number from 1 to 50");
  const cursor = q.cursor && /^[A-Za-z0-9_-]{1,40}$/.test(q.cursor) ? q.cursor : null;

  const farmers = (await db.farmer.findMany({
    where: { organizationId: client.organizationId, creditConsentAt: { not: null } },
    orderBy: { id: "asc" },
    take: n + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: { id: true, code: true, fullName: true },
  })) as { id: string; code: string; fullName: string }[];
  const page = farmers.slice(0, n);
  const scores = await scoreFarmers(client.organizationId, page.map((f) => f.id));

  return {
    status: 200,
    body: {
      data: page.map((f) => summary(f.code, f.fullName, scores.get(f.id) as ScoreResult)),
      next_cursor: farmers.length > n ? page[page.length - 1].id : null,
    },
  };
}

export async function getCreditProfile(client: BankClientCtx, code: string, q: { loanAmount?: string | null; termMonths?: string | null }): Promise<ApiResult> {
  const notFound = () => apiError(404, "not_found", "No credit profile for this farmer");
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(code)) return notFound();

  const wantsLoan = (q.loanAmount ?? "") !== "" || (q.termMonths ?? "") !== "";
  let loan: { amount: number; termMonths: number } | null = null;
  if (wantsLoan) {
    const amount = Number(q.loanAmount);
    const term = Number(q.termMonths);
    if (!(amount > 0 && amount <= 1e10) || !Number.isInteger(term) || term < 1 || term > 120) {
      return apiError(400, "invalid_loan", "Send both loan_amount (TZS, more than 0) and term_months (a whole number from 1 to 120), or neither");
    }
    loan = { amount, termMonths: term };
  }

  // A farmer without the credit-profile consent looks exactly like a farmer that does not exist.
  const farmer = (await db.farmer.findFirst({
    where: { organizationId: client.organizationId, code, creditConsentAt: { not: null } },
    select: { id: true, code: true, fullName: true, creditConsentAt: true },
  })) as { id: string; code: string; fullName: string; creditConsentAt: Date | null } | null;
  if (!farmer) return notFound();

  const result = (await scoreFarmers(client.organizationId, [farmer.id])).get(farmer.id) as ScoreResult;

  await db.$transaction(async (tx: Tx) => {
    await recordAudit(tx, {
      organizationId: client.organizationId,
      actorId: `bank:${client.id}`,
      action: "CREDIT_PROFILE_READ",
      entity: "Farmer",
      entityId: farmer.id,
      label: farmer.code,
    });
  });

  const a = result.affordability;
  return {
    status: 200,
    body: {
      ...summary(farmer.code, farmer.fullName, result),
      consent_given_at: farmer.creditConsentAt?.toISOString() ?? null,
      components: result.components.map((c) => ({ key: c.key, points: c.points, max: c.max, level: c.level, value: c.value, value_unit: VALUE_UNIT[c.key] })),
      history: { first_delivery: result.history.firstDelivery, months: result.history.months, deliveries: result.history.deliveries },
      affordability: {
        currency: "TZS",
        term_months: loan?.termMonths ?? a.termMonths,
        conservative_monthly_income: a.conservativeMonthlyIncome,
        max_monthly_deduction: a.maxMonthlyDeduction,
        indicative_ceiling: loan ? (a.maxMonthlyDeduction === null ? null : a.maxMonthlyDeduction * loan.termMonths) : a.indicativeCeiling,
        deduction_share: DEFAULT_CONFIG.deductionShare,
      },
      ...(loan ? { loan_check: loanJson(assessLoan(a, loan), loan) } : {}),
      disclaimer: DISCLAIMER,
    },
  };
}

function loanJson(c: ReturnType<typeof assessLoan>, loan: { amount: number; termMonths: number }) {
  if (!c.assessable) return { assessable: false, reason: c.reason, amount: loan.amount, term_months: loan.termMonths };
  return {
    assessable: true,
    amount: loan.amount,
    term_months: loan.termMonths,
    monthly_repayment_before_interest: c.monthlyRepayment,
    share_of_income: c.shareOfIncome,
    within_capacity: c.affordable,
  };
}
