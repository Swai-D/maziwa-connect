import { db } from "@/lib/db";
import { canAccess } from "@/lib/auth/permissions";
import type { Session } from "@/lib/auth/session";
import { farmerScope } from "@/lib/farmers/queries";
import { eatDay } from "@/lib/statements/core";
import { bucketLitres, lastDays } from "./figures-core";

export type Figures = {
  week: { day: string; litres: number }[];
  gradeMix: { grade: string; litres: number; deliveries: number }[];
  /** Money for this month; only for people who may approve. */
  money: { approved: number; paid: number; pending: number } | null;
};

const APPROVED = ["APPROVED", "SENT_TO_BANK", "BANK_APPROVED", "PAID", "FAILED"];

export async function getFigures(session: Session, now = new Date()): Promise<Figures | null> {
  const scope = farmerScope(session);
  const days = lastDays(7, now);
  const monthStart = new Date(`${eatDay(now).slice(0, 8)}01T00:00:00+03:00`);
  const withMoney = canAccess(session.role, "approvals");
  try {
    const [recent, grades, byStatus] = await Promise.all([
      db.delivery.findMany({ where: { ...scope, status: { not: "DRAFT" }, createdAt: { gte: new Date(`${days[0]}T00:00:00+03:00`) } }, select: { createdAt: true, litres: true } }),
      db.delivery.groupBy({ by: ["grade"], where: { ...scope, status: { not: "DRAFT" }, grade: { not: null }, createdAt: { gte: monthStart } }, _sum: { litres: true }, _count: { _all: true } }),
      withMoney ? db.delivery.groupBy({ by: ["status"], where: { ...scope, status: { in: APPROVED as never[] }, createdAt: { gte: monthStart } }, _sum: { totalAmount: true } }) : Promise.resolve([]),
    ]);
    const cents = (v: unknown) => Math.round(Number(v ?? 0) * 100);
    let approved = 0;
    let paid = 0;
    for (const g of byStatus as { status: string; _sum: { totalAmount: unknown } }[]) {
      approved += cents(g._sum.totalAmount);
      if (g.status === "PAID") paid += cents(g._sum.totalAmount);
    }
    return {
      week: bucketLitres((recent as { createdAt: Date; litres: unknown }[]).map((r) => ({ createdAt: r.createdAt, litres: Number(r.litres) })), days),
      gradeMix: (grades as { grade: string; _sum: { litres: unknown }; _count: { _all: number } }[])
        .map((g) => ({ grade: g.grade, litres: Number(g._sum.litres ?? 0), deliveries: g._count._all }))
        .sort((a, b) => a.grade.localeCompare(b.grade)),
      money: withMoney ? { approved: approved / 100, paid: paid / 100, pending: (approved - paid) / 100 } : null,
    };
  } catch (e) {
    console.error("Dashboard figures failed:", e);
    return null;
  }
}
