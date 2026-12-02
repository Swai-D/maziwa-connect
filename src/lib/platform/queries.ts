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
  limitUsers: number | null;
  limitFarmers: number | null;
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
  limitUsers: number | null;
  limitFarmers: number | null;
  _count: { users: number; farmers: number; deliveries: number };
  auditLogs: { createdAt: Date }[];
};

export async function listShops(): Promise<ShopRow[] | null> {
  try {
    const rows = (await db.organization.findMany({
      where: { isPlatform: false },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, name: true, plan: true, status: true, paidUntil: true, trialEndsAt: true, deletedAt: true, createdAt: true, limitUsers: true, limitFarmers: true,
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
      limitUsers: o.limitUsers,
      limitFarmers: o.limitFarmers,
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

// ───────────── Billing ─────────────

export type PlanRow = { id: string; code: string; name: string; monthlyPrice: number; annualPrice: number | null; maxUsers: number | null; maxFarmers: number | null; maxCenters: number | null; active: boolean; sortOrder: number; shops: number };

export async function listPlans(): Promise<PlanRow[] | null> {
  try {
    const plans = (await db.subscriptionPlan.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] })) as Omit<PlanRow, "shops">[];
    const counts = (await db.organization.groupBy({ by: ["plan"], where: { isPlatform: false, deletedAt: null }, _count: { _all: true } })) as unknown as { plan: string; _count: { _all: number } }[];
    return plans.map((p) => ({ ...p, shops: counts.find((c) => c.plan === p.code)?._count._all ?? 0 }));
  } catch (e) {
    console.error("Plan list failed:", e);
    return null;
  }
}

export type PaymentRow = { id: string; shop: string; shopId: string; planName: string; months: number; amount: number; discount: number; discountReason: string | null; method: string; reference: string | null; note: string | null; paidOn: Date; periodStart: Date; periodEnd: Date };
type RawPayment = Omit<PaymentRow, "shop" | "shopId"> & { organizationId: string; organization: { name: string } };
export const PAYMENTS_PAGE = 20;

const mapPayment = (p: RawPayment): PaymentRow => ({ id: p.id, shop: p.organization.name, shopId: p.organizationId, planName: p.planName, months: p.months, amount: p.amount, discount: p.discount, discountReason: p.discountReason, method: p.method, reference: p.reference, note: p.note, paidOn: p.paidOn, periodStart: p.periodStart, periodEnd: p.periodEnd });
const PAYMENT_SELECT = { id: true, organizationId: true, planName: true, months: true, amount: true, discount: true, discountReason: true, method: true, reference: true, note: true, paidOn: true, periodStart: true, periodEnd: true, organization: { select: { name: true } } } as const;

/** Every subscription payment across shops (the platform's own revenue records), newest first. */
export async function listPayments(page: number, shopId?: string): Promise<{ rows: PaymentRow[]; total: number; sum: number } | null> {
  const where = shopId ? { organizationId: shopId } : {};
  try {
    const [rows, total, agg] = await Promise.all([
      db.subscriptionPayment.findMany({ where, orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }], skip: (Math.max(1, page) - 1) * PAYMENTS_PAGE, take: PAYMENTS_PAGE, select: PAYMENT_SELECT }),
      db.subscriptionPayment.count({ where }),
      db.subscriptionPayment.aggregate({ where, _sum: { amount: true } }),
    ]);
    return { rows: (rows as RawPayment[]).map(mapPayment), total, sum: Number((agg as { _sum: { amount: number | null } })._sum.amount ?? 0) };
  } catch (e) {
    console.error("Payment list failed:", e);
    return null;
  }
}

/** Up to 5,000 payments for the CSV export. */
export async function paymentsForExport(): Promise<PaymentRow[] | null> {
  try {
    const rows = (await db.subscriptionPayment.findMany({ orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }], take: 5000, select: PAYMENT_SELECT })) as RawPayment[];
    return rows.map(mapPayment);
  } catch (e) {
    console.error("Payment export failed:", e);
    return null;
  }
}

export type NoticeRow = { id: string; shop: string; shopId: string; method: string | null; reference: string | null; amount: number | null; message: string | null; status: "PENDING" | "HANDLED"; createdAt: Date; handledAt: Date | null };

export async function listNotices(showAll: boolean): Promise<NoticeRow[] | null> {
  try {
    const rows = (await db.paymentNotice.findMany({ where: showAll ? {} : { status: "PENDING" }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, organizationId: true, method: true, reference: true, amount: true, message: true, status: true, createdAt: true, handledAt: true, organization: { select: { name: true } } } })) as (Omit<NoticeRow, "shop" | "shopId"> & { organizationId: string; organization: { name: string } })[];
    return rows.map(({ organization, organizationId, ...r }) => ({ ...r, shop: organization.name, shopId: organizationId }));
  } catch (e) {
    console.error("Notice list failed:", e);
    return null;
  }
}

export async function pendingNoticeCount(): Promise<number> {
  try {
    return await db.paymentNotice.count({ where: { status: "PENDING" } });
  } catch {
    return 0;
  }
}

export type Overview = { revenueThisMonth: number; recentPayments: PaymentRow[]; recentShops: { id: string; name: string; createdAt: Date }[]; renewals: { id: string; name: string; endsOn: Date; daysLeft: number }[]; pendingNotices: number };

const RENEW_WARN_DAYS = 7;

/** The dashboard extras: money this month, last payments, newest shops, who needs renewing soon, open "we paid" messages. */
export async function getOverview(shops: ShopRow[], now: Date = new Date()): Promise<Overview | null> {
  try {
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [agg, recent, pending] = await Promise.all([
      db.subscriptionPayment.aggregate({ where: { paidOn: { gte: monthStart } }, _sum: { amount: true } }),
      db.subscriptionPayment.findMany({ orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }], take: 5, select: PAYMENT_SELECT }),
      pendingNoticeCount(),
    ]);
    const open = shops.filter((s) => !s.deleted && s.status !== "SUSPENDED");
    const renewals = open
      .filter((s) => s.daysLeft !== null && s.daysLeft <= RENEW_WARN_DAYS)
      .map((s) => ({ id: s.id, name: s.name, endsOn: (s.status === "TRIAL" ? s.trialEndsAt : s.paidUntil) as Date, daysLeft: s.daysLeft as number }))
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 8);
    return {
      revenueThisMonth: Number((agg as { _sum: { amount: number | null } })._sum.amount ?? 0),
      recentPayments: (recent as RawPayment[]).map(mapPayment),
      recentShops: shops.filter((s) => !s.deleted).slice(0, 5).map((s) => ({ id: s.id, name: s.name, createdAt: s.createdAt })),
      renewals,
      pendingNotices: pending,
    };
  } catch (e) {
    console.error("Overview failed:", e);
    return null;
  }
}

/** One shop for its detail page: the facts the platform may know, its owner's contact, and its own payment history. */
export async function getShop(id: string): Promise<{ shop: ShopRow; owner: { name: string; email: string } | null; plan: PlanRow | null; payments: PaymentRow[] } | null> {
  try {
    const all = await listShops();
    const shop = all?.find((s) => s.id === id);
    if (!shop) return null;
    const [owner, payments, plans] = await Promise.all([
      db.user.findFirst({ where: { organizationId: id, role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { name: true, email: true } }),
      db.subscriptionPayment.findMany({ where: { organizationId: id }, orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }], take: 20, select: PAYMENT_SELECT }),
      listPlans(),
    ]);
    return { shop, owner: owner as { name: string; email: string } | null, plan: plans?.find((p) => p.code === shop.plan) ?? null, payments: (payments as RawPayment[]).map(mapPayment) };
  } catch (e) {
    console.error("Shop lookup failed:", e);
    return null;
  }
}

export type BackupStatus = "OK" | "OFFSITE_FAILED" | "FAILED" | "STALE" | "NONE";
export type BackupRow = { id: string; startedAt: Date; status: string; file: string | null; bytes: number | null; offsite: boolean; error: string | null };

/** Backups are judged on what the last run did and how long ago the last good one was. */
export function backupHealth(runs: BackupRow[], now = new Date(), maxAgeHours = 12): BackupStatus {
  if (!runs.length) return "NONE";
  const lastGood = runs.find((r) => r.status === "OK" || r.status === "OFFSITE_FAILED");
  if (!lastGood || now.getTime() - lastGood.startedAt.getTime() > maxAgeHours * 3_600_000) return "STALE";
  if (runs[0].status === "FAILED") return "FAILED";
  if (runs[0].status === "OFFSITE_FAILED") return "OFFSITE_FAILED";
  return "OK";
}

export async function listBackupRuns(take = 20): Promise<BackupRow[]> {
  try {
    const rows = (await db.backupRun.findMany({ orderBy: { startedAt: "desc" }, take, select: { id: true, startedAt: true, status: true, file: true, bytes: true, offsite: true, error: true } })) as (Omit<BackupRow, "bytes"> & { bytes: bigint | null })[];
    return rows.map((r) => ({ ...r, bytes: r.bytes === null ? null : Number(r.bytes) }));
  } catch {
    return [];
  }
}
