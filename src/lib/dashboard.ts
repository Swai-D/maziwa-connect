import { db } from "@/lib/db";
import { canAccess, type Section } from "@/lib/auth/permissions";
import type { Session } from "@/lib/auth/session";
import { startOfTodayEAT } from "@/lib/ui/format";
import type { DeliveryStatusKey } from "@/lib/ui/status";

type DeliveryRow = {
  id: string;
  litres: unknown;
  grade: string | null;
  status: string;
  createdAt: Date;
  farmer: { fullName: string };
};
type EventRow = { id: string; toStatus: string; createdAt: Date; delivery: { farmer: { fullName: string } } };

export type DashboardData = {
  litresToday: number;
  deliveriesToday: number;
  total: number;
  counts: Record<DeliveryStatusKey, number>;
  attention: {
    id: string;
    farmer: string;
    litres: number;
    status: DeliveryStatusKey;
    grade: string | null;
    createdAt: Date;
  }[];
  attentionKind: "approvals" | "problems";
  activity: { id: string; farmer: string; toStatus: DeliveryStatusKey; createdAt: Date }[];
  steps: { key: string; title: string; hint: string; href: string; done: boolean }[];
};

const ALL_STATUSES: DeliveryStatusKey[] = [
  "DRAFT",
  "GRADED",
  "PENDING_APPROVAL",
  "APPROVED",
  "SENT_TO_BANK",
  "BANK_APPROVED",
  "PAID",
  "REJECTED",
  "FAILED",
];

/** Figures for the dashboard, limited to the person's organisation (and center, if they have one).
 *  Returns null when the database cannot be reached so the page can say so instead of crashing. */
export async function getDashboardData(session: Session): Promise<DashboardData | null> {
  const scope = {
    organizationId: session.organizationId,
    ...(session.centerId ? { centerId: session.centerId } : {}),
  };
  const attentionKind = canAccess(session.role, "approvals") ? "approvals" : "problems";
  try {
    const [today, grouped, attention, events, farmers, prices, anyApproved] = await Promise.all([
      db.delivery.aggregate({
        where: { ...scope, createdAt: { gte: startOfTodayEAT() } },
        _sum: { litres: true },
        _count: { _all: true },
      }),
      db.delivery.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
      db.delivery.findMany({
        where:
          attentionKind === "approvals"
            ? { ...scope, status: "PENDING_APPROVAL" }
            : {
                ...scope,
                status: { in: ["REJECTED", "FAILED"] },
                ...(session.role === "OPERATOR" ? { recordedById: session.userId } : {}),
              },
        orderBy: { createdAt: "asc" },
        take: 5,
        include: { farmer: { select: { fullName: true } } },
      }),
      db.deliveryEvent.findMany({
        where: { delivery: scope },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { delivery: { select: { farmer: { select: { fullName: true } } } } },
      }),
      db.farmer.count({ where: { organizationId: session.organizationId } }),
      db.priceList.count({ where: { organizationId: session.organizationId, active: true } }),
      db.delivery.count({ where: { ...scope, status: { in: ["APPROVED", "SENT_TO_BANK", "BANK_APPROVED", "PAID"] } } }),
    ]);

    const counts = Object.fromEntries(ALL_STATUSES.map((s) => [s, 0])) as Record<DeliveryStatusKey, number>;
    for (const g of grouped as { status: string; _count: { _all: number } }[]) counts[g.status as DeliveryStatusKey] = g._count._all;
    const total = ALL_STATUSES.reduce((a, s) => a + counts[s], 0);

    return {
      litresToday: Number(today._sum.litres ?? 0),
      deliveriesToday: today._count._all,
      total,
      counts,
      attentionKind,
      attention: (attention as DeliveryRow[]).map((d) => ({
        id: d.id,
        farmer: d.farmer.fullName,
        litres: Number(d.litres),
        status: d.status as DeliveryStatusKey,
        grade: d.grade,
        createdAt: d.createdAt,
      })),
      activity: (events as EventRow[]).map((e) => ({
        id: e.id,
        farmer: e.delivery.farmer.fullName,
        toStatus: e.toStatus as DeliveryStatusKey,
        createdAt: e.createdAt,
      })),
      steps: [
        { key: "farmer", title: "Register your first farmer", hint: "Farmers are paid by their phone number, so add it with the name.", href: "/farmers", done: farmers > 0 },
        { key: "prices", title: "Set the price list", hint: "A price per litre for each milk grade.", href: "/prices", done: prices > 0 },
        { key: "delivery", title: "Record a delivery", hint: "Enter litres and test readings; the grade and price are worked out for you.", href: "/new-delivery", done: total > 0 },
        { key: "approve", title: "Approve a price", hint: "The manager checks the price before the bank is asked to pay.", href: "/approvals", done: anyApproved > 0 },
      ].filter((s) => canAccess(session.role, s.href.slice(1) as Section)),
    };
  } catch (e) {
    console.error("Dashboard query failed:", e);
    return null;
  }
}
