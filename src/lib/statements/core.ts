/** A farmer's transaction statement: every delivery in a period with totals. Frozen and sealed when issued. */
export type StatementRow = { number: string; date: string; litres: number; grade: string | null; pricePerLitre: number | null; total: number | null; status: string };
export type StatementTotals = { deliveries: number; litres: number; gross: number; paid: number; pending: number };
export type StatementData = {
  v: 1;
  number: string;
  issuedAt: string;
  organization: string;
  center: string;
  farmer: { name: string; code: string };
  period: { from: string; to: string };
  rows: StatementRow[];
  totals: StatementTotals;
};

export const PERIODS = ["month", "3m", "6m", "12m"] as const;
export type PeriodKind = (typeof PERIODS)[number];
export const isPeriod = (p: unknown): p is PeriodKind => (PERIODS as readonly string[]).includes(p as string);

const EAT_MS = 3 * 3600_000;
export const eatDay = (d: Date) => new Date(d.getTime() + EAT_MS).toISOString().slice(0, 10);

/** Dates (YYYY-MM-DD, East Africa time) covered by a period ending today. */
export function periodRange(kind: PeriodKind, now = new Date()): { from: string; to: string } {
  const to = eatDay(now);
  if (kind === "month") return { from: `${to.slice(0, 8)}01`, to };
  const months = kind === "3m" ? 3 : kind === "6m" ? 6 : 12;
  const [y, m, day] = to.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 - months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last) + 1); // the day after the same date N months ago
  return { from: target.toISOString().slice(0, 10), to };
}

// Money is added in cents so totals never pick up fractions.
const cents = (n: number) => Math.round(n * 100);

const COUNTED = new Set(["APPROVED", "SENT_TO_BANK", "BANK_APPROVED", "PAID", "FAILED"]); // price approved
const NOT_COUNTED = new Set(["REJECTED", "DRAFT"]);

/** Litres: everything that was not rejected. Gross: approved deliveries. Paid: paid ones. Pending: gross minus paid. */
export function summarize(rows: StatementRow[]): StatementTotals {
  let litres = 0;
  let gross = 0;
  let paid = 0;
  for (const r of rows) {
    if (NOT_COUNTED.has(r.status)) continue;
    litres += cents(r.litres);
    if (COUNTED.has(r.status) && r.total !== null) {
      gross += cents(r.total);
      if (r.status === "PAID") paid += cents(r.total);
    }
  }
  return { deliveries: rows.length, litres: litres / 100, gross: gross / 100, paid: paid / 100, pending: (gross - paid) / 100 };
}
