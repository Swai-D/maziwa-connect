import { db } from "@/lib/db";
import type { Session } from "@/lib/auth/session";
import { farmerScope } from "@/lib/farmers/queries";

export type StatementSummary = { id: string; number: string; from: string; to: string; issuedAt: Date };

export async function listStatementsFor(session: Session, farmerId: string): Promise<StatementSummary[]> {
  try {
    const rows = (await db.farmerStatement.findMany({
      where: { farmerId, organizationId: session.organizationId, farmer: farmerScope(session) },
      orderBy: { issuedAt: "desc" },
      take: 20,
      select: { id: true, number: true, periodFrom: true, periodTo: true, issuedAt: true },
    })) as { id: string; number: string; periodFrom: Date; periodTo: Date; issuedAt: Date }[];
    return rows.map((r) => ({ id: r.id, number: r.number, from: r.periodFrom.toISOString().slice(0, 10), to: r.periodTo.toISOString().slice(0, 10), issuedAt: r.issuedAt }));
  } catch (e) {
    console.error("Statement list failed:", e);
    return [];
  }
}
