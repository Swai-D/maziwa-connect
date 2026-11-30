import { getSession } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { toCsv } from "@/lib/export/csv";
import { paymentsForExport } from "@/lib/platform/queries";
import type { Key } from "@/i18n";

export const dynamic = "force-dynamic";
const day = (d: Date) => d.toISOString().slice(0, 10);

/** The platform's own revenue records as CSV. Platform administrators only. */
export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "PLATFORM_ADMIN") return new Response("Unauthorized", { status: 401 });
  const rows = await paymentsForExport();
  if (!rows) return new Response("Could not load payments", { status: 500 });
  const { t } = await getT();
  const csv = toCsv(
    ["date", "shop", "plan", "months", "periodStart", "periodEnd", "listPrice", "discount", "amount", "method", "reference", "note"].map((k) => t(`platform.paymentsPage.csv.${k}` as Key)),
    rows.map((p) => [day(p.paidOn), p.shop, p.planName, p.months, day(p.periodStart), day(p.periodEnd), p.amount + p.discount, p.discount, p.amount, t(`platform.method.${p.method}` as Key), p.reference, p.note]),
  );
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="subscription-payments-${day(new Date())}.csv"`, "Cache-Control": "no-store" } });
}
