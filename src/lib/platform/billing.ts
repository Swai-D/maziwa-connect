/** Pure billing rules for subscription payments (whole Tanzanian shillings). No database, so they are easy to test. */
import type { Key } from "@/i18n";

export const METHODS = ["MOBILE_MONEY", "BANK_TRANSFER", "CASH", "OTHER"] as const;
export type Method = (typeof METHODS)[number];
export const isMethod = (v: unknown): v is Method => typeof v === "string" && (METHODS as readonly string[]).includes(v);

/** Months a payment can cover. */
export const MONTH_CHOICES = [1, 3, 6, 12] as const;

export type PlanPrices = { monthlyPrice: number; annualPrice: number | null };

/** The list price for a number of months: twelve months use the annual price when there is one. */
export function listPrice(plan: PlanPrices, months: number): number {
  return months === 12 && plan.annualPrice ? plan.annualPrice : plan.monthlyPrice * months;
}

/** Add months to a date (UTC, date only). 31 January + 1 month is 28/29 February, never 3 March. */
export function addMonths(d: Date, months: number): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), last)));
}

/** A day with the time removed. */
export const dayOf = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** The period a payment buys. It starts at the current end date if that is still ahead of the payment day, otherwise on
 *  the payment day (a late payer does not get the gap for free). */
export function renewalPeriod(paidUntil: Date | null, paidOn: Date, months: number): { start: Date; end: Date } {
  const on = dayOf(paidOn);
  const start = paidUntil && dayOf(paidUntil).getTime() > on.getTime() ? dayOf(paidUntil) : on;
  return { start, end: addMonths(start, months) };
}

export type RenewalInput = { months: unknown; method: unknown; paidOn: unknown; discount: unknown; discountReason: unknown; reference: unknown; note: unknown; idempotencyKey: unknown };
export type Renewal = { months: number; method: Method; paidOn: Date; discount: number; discountReason: string | null; reference: string | null; note: string | null; idempotencyKey: string };

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

export function validateRenewal(raw: RenewalInput, price: number, today: Date = new Date()): { ok: true; value: Renewal } | { ok: false; error: Key } {
  const months = Number(raw.months);
  if (!(MONTH_CHOICES as readonly number[]).includes(months)) return { ok: false, error: "platform.err.months" };
  if (!isMethod(raw.method)) return { ok: false, error: "platform.err.method" };
  const on = typeof raw.paidOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.paidOn) ? new Date(`${raw.paidOn}T00:00:00Z`) : null;
  if (!on || Number.isNaN(on.getTime())) return { ok: false, error: "platform.err.date" };
  if (on.getTime() > dayOf(today).getTime() + 86_400_000) return { ok: false, error: "platform.err.future" }; // one day of slack for time zones
  const discount = raw.discount === "" || raw.discount === undefined || raw.discount === null ? 0 : Number(raw.discount);
  if (!Number.isInteger(discount) || discount < 0) return { ok: false, error: "platform.err.discount" };
  if (discount > price) return { ok: false, error: "platform.err.discountTooBig" };
  const discountReason = clean(raw.discountReason, 250);
  if (discount > 0 && discountReason.length < 3) return { ok: false, error: "platform.err.discountReason" };
  const key = clean(raw.idempotencyKey, 64);
  if (key.length < 8) return { ok: false, error: "platform.err.server" };
  return { ok: true, value: { months, method: raw.method, paidOn: on, discount, discountReason: discount > 0 ? discountReason : null, reference: clean(raw.reference, 100) || null, note: clean(raw.note, 500) || null, idempotencyKey: key } };
}

export type PlanInput = { code: unknown; name: unknown; monthlyPrice: unknown; annualPrice: unknown; maxUsers: unknown; maxFarmers: unknown; maxCenters: unknown; active: unknown; sortOrder: unknown };
export type Plan = { code: string; name: string; monthlyPrice: number; annualPrice: number | null; maxUsers: number | null; maxFarmers: number | null; maxCenters: number | null; active: boolean; sortOrder: number };

const optInt = (v: unknown, max: number): number | null | "bad" => {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : "bad";
};

export function validatePlan(raw: PlanInput): { ok: true; value: Plan } | { ok: false; error: Key } {
  const code = clean(raw.code, 30).toLowerCase();
  if (!/^[a-z][a-z0-9-]{1,29}$/.test(code)) return { ok: false, error: "platform.err.planCode" };
  const name = clean(raw.name, 60);
  if (name.length < 2) return { ok: false, error: "platform.err.planName" };
  const monthly = Number(raw.monthlyPrice);
  if (!Number.isInteger(monthly) || monthly < 1 || monthly > 100_000_000) return { ok: false, error: "platform.err.price" };
  const annual = optInt(raw.annualPrice, 1_000_000_000);
  if (annual === "bad" || annual === 0) return { ok: false, error: "platform.err.price" };
  const users = optInt(raw.maxUsers, 100_000);
  const farmers = optInt(raw.maxFarmers, 10_000_000);
  const centers = optInt(raw.maxCenters, 10_000);
  if (users === "bad" || farmers === "bad" || centers === "bad") return { ok: false, error: "platform.err.limit" };
  const sort = Number(raw.sortOrder ?? 0);
  if (!Number.isInteger(sort) || sort < 0 || sort > 1000) return { ok: false, error: "platform.err.limit" };
  return { ok: true, value: { code, name, monthlyPrice: monthly, annualPrice: annual, maxUsers: users, maxFarmers: farmers, maxCenters: centers, active: raw.active !== false, sortOrder: sort } };
}

export type NoticeInput = { method: unknown; reference: unknown; amount: unknown; message: unknown };
export function validateNotice(raw: NoticeInput): { ok: true; value: { method: Method | null; reference: string | null; amount: number | null; message: string | null } } | { ok: false; error: Key } {
  const method = raw.method === "" || raw.method === undefined || raw.method === null ? null : isMethod(raw.method) ? raw.method : "bad";
  if (method === "bad") return { ok: false, error: "platform.err.method" };
  const amount = raw.amount === "" || raw.amount === undefined || raw.amount === null ? null : Number(raw.amount);
  if (amount !== null && (!Number.isInteger(amount) || amount < 1 || amount > 1_000_000_000)) return { ok: false, error: "platform.err.price" };
  const reference = clean(raw.reference, 100) || null;
  const message = clean(raw.message, 500) || null;
  if (!reference && !message) return { ok: false, error: "platform.err.noticeEmpty" };
  return { ok: true, value: { method, reference, amount, message } };
}
