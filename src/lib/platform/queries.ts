import { db } from "@/lib/db";
import { accessState, daysLeft, type AccessState } from "./subscription";

/** What the platform may see about a shop: who it is, its plan and dates, and COUNTS. Never a farmer, delivery, price or payment. */
export type ShopRow = {
  id: string;
  name: string;
  plan: string;
  status: "ACTIVE" | "TRIAL" | "SUSPENDED";
  deleted: boolean;
  access: AccessState;
  daysLeft: number | null;
  paidUntil: Date | null;
  trialEndsAt: Date | null;
  createdAt: Date;
  users: number;
  farmers: number;
  deliveries: number;
  lastActivity: Date | null;
};

type Raw = {
  id: string;
  name: string;
  plan: string;
  status: "ACTIVE" | "TRIAL" | "SUSPENDED";
  paidUntil: Date | null;
  trialEndsAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  _count: { users: number; farmers: number; deliveries: number };
  auditLogs: { createdAt: Date }[];
};

export async function listShops(): Promise<ShopRow[] | null> {
  try {
    const rows = (await db.organization.findMany({
      where: { isPlatform: false },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, name: true, plan: true, status: true, paidUntil: true, trialEndsAt: true, deletedAt: true, createdAt: true,
        _count: { select: { users: true, farmers: true, deliveries: true } },
        // Only the time of the latest log line: enough to show "last active", nothing about what happened.
        auditLogs: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      },
    })) as Raw[];
    return rows.map((o) => ({
      id: o.id,
      name: o.name,
      plan: o.plan,
      status: o.status,
      deleted: !!o.deletedAt,
      access: accessState(o),
      daysLeft: daysLeft(o),
      paidUntil: o.paidUntil,
      trialEndsAt: o.trialEndsAt,
      createdAt: o.createdAt,
      users: o._count.users,
      farmers: o._count.farmers,
      deliveries: o._count.deliveries,
      lastActivity: o.auditLogs[0]?.createdAt ?? null,
    }));
  } catch (e) {
    console.error("Shop list failed:", e);
    return null;
  }
}

export type PlatformTotals = { shops: number; active: number; trial: number; locked: number; users: number; farmers: number; deliveries: number };

export function totals(rows: ShopRow[]): PlatformTotals {
  const open = rows.filter((r) => !r.deleted);
  return {
    shops: open.length,
    active: open.filter((r) => r.access === "active" || r.access === "grace").length,
    trial: open.filter((r) => r.status === "TRIAL" && r.access !== "suspended").length,
    locked: open.filter((r) => r.access === "readonly" || r.access === "suspended").length,
    users: open.reduce((n, r) => n + r.users, 0),
    farmers: open.reduce((n, r) => n + r.farmers, 0),
    deliveries: open.reduce((n, r) => n + r.deliveries, 0),
  };
}
