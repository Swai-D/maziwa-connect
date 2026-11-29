import { getSession } from "@/lib/auth/guard";
import { getT } from "@/i18n/server";
import { recordAudit } from "@/lib/audit";
import { db, type Tx } from "@/lib/db";
import { farmerScope } from "@/lib/farmers/queries";
import { toCsv } from "@/lib/export/csv";
import { eatDay } from "@/lib/statements/core";
import { statusLabel } from "@/lib/ui/status";

export const dynamic = "force-dynamic";
const MAX_ROWS = 20_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Deliveries for a centre's own books, as CSV. Managers and administrators only; every export is audited. */
export async function GET(req: Request) {
  const session = await getSession();
  if (!session || (session.role !== "ADMIN" && session.role !== "CENTER_MANAGER")) return new Response("Unauthorized", { status: 401 });
  const sp = new URL(req.url).searchParams;
  const today = eatDay(new Date());
  const from = DAY.test(sp.get("from") ?? "") ? (sp.get("from") as string) : `${today.slice(0, 8)}01`;
  const to = DAY.test(sp.get("to") ?? "") ? (sp.get("to") as string) : today;
  const { t } = await getT();

  const rows = (await db.delivery.findMany({
    where: { ...farmerScope(session), createdAt: { gte: new Date(`${from}T00:00:00+03:00`), lt: new Date(new Date(`${to}T00:00:00+03:00`).getTime() + 86_400_000) } },
    orderBy: { createdAt: "asc" },
    take: MAX_ROWS,
    select: { number: true, createdAt: true, litres: true, grade: true, pricePerLitre: true, totalAmount: true, status: true, farmer: { select: { code: true, fullName: true } } },
  })) as { number: string; createdAt: Date; litres: unknown; grade: string | null; pricePerLitre: unknown; totalAmount: unknown; status: string; farmer: { code: string; fullName: string } }[];

  await db.$transaction((tx: Tx) =>
    recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "EXPORT", entity: "Delivery", entityId: `${from}..${to}`, label: `${rows.length}`, changes: null }),
  );

  const csv = toCsv(
    [t("export.colOrder"), t("export.colDate"), t("export.colFarmerNo"), t("export.colFarmer"), t("export.colLitres"), t("export.colGrade"), t("export.colPrice"), t("export.colTotal"), t("export.colStatus")],
    rows.map((d) => [d.number, eatDay(d.createdAt), d.farmer.code, d.farmer.fullName, Number(d.litres), d.grade ? d.grade.replace("GRADE_", "") : "", d.pricePerLitre === null ? "" : Number(d.pricePerLitre), d.totalAmount === null ? "" : Number(d.totalAmount), statusLabel(d.status, t)]),
  );
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="deliveries-${from}-${to}.csv"`, "Cache-Control": "no-store" } });
}
