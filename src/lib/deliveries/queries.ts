import { db } from "@/lib/db";
import type { Session } from "@/lib/auth/session";
import { bankActorNames } from "@/lib/actors";
import { farmerScope } from "@/lib/farmers/queries";
import { GRADES, parseRules, type Grade, type GradingRules, type Readings, type Assessment } from "@/lib/grading/engine";

export const PAGE_SIZE = 15;
/** The price of each grade. Grade 4 stays null: it is not accepted for processing. */
export type Prices = Record<Grade, number | null>;

export type Setup = {
  profile: { id: string; name: string; version: number; rules: GradingRules };
  prices: Prices;
  pricesSince: Date | null;
};

/** The grading profile and price list in force right now for an organisation. */
export async function getSetup(organizationId: string): Promise<Setup | null> {
  try {
    const [profile, list] = await Promise.all([
      db.gradingProfile.findFirst({ where: { organizationId, active: true }, orderBy: [{ effectiveFrom: "desc" }, { version: "desc" }] }),
      db.priceList.findFirst({
        where: { organizationId, active: true },
        orderBy: { effectiveFrom: "desc" },
        include: { items: true },
      }),
    ]);
    if (!profile) return null;
    const prices: Prices = { GRADE_1: null, GRADE_2: null, GRADE_3: null, GRADE_4: null };
    for (const i of (list?.items ?? []) as { grade: Grade; pricePerLitre: unknown }[]) {
      if (i.grade in prices) prices[i.grade as keyof Prices] = Number(i.pricePerLitre);
    }
    return {
      profile: { id: profile.id, name: profile.name, version: profile.version, rules: parseRules(profile.rules) },
      prices,
      pricesSince: list?.effectiveFrom ?? null,
    };
  } catch (e) {
    console.error("Could not load grading setup:", e);
    return null;
  }
}

export type DeliveryRow = {
  id: string;
  number: string;
  farmer: string;
  litres: number;
  grade: Grade | null;
  status: string;
  total: number | null;
  createdAt: Date;
};

type DbRow = {
  id: string;
  number: string;
  litres: unknown;
  grade: Grade | null;
  status: string;
  totalAmount: unknown;
  createdAt: Date;
  farmer: { fullName: string };
};

export async function listDeliveries(
  session: Session,
  opts: { q: string; page: number },
): Promise<{ rows: DeliveryRow[]; total: number; all: number } | null> {
  const q = opts.q.trim();
  const scope = farmerScope(session); // same rule: organisation, plus own center for center users
  const where = q
    ? { ...scope, OR: [{ number: { contains: q, mode: "insensitive" as const } }, { farmer: { fullName: { contains: q, mode: "insensitive" as const } } }] }
    : scope;
  try {
    const [rows, total, all] = await Promise.all([
      db.delivery.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (Math.max(1, opts.page) - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, number: true, litres: true, grade: true, status: true, totalAmount: true, createdAt: true, farmer: { select: { fullName: true } } },
      }),
      db.delivery.count({ where }),
      db.delivery.count({ where: scope }),
    ]);
    return {
      rows: (rows as DbRow[]).map((d) => ({
        id: d.id,
        number: d.number,
        farmer: d.farmer.fullName,
        litres: Number(d.litres),
        grade: d.grade,
        status: d.status,
        total: d.totalAmount === null ? null : Number(d.totalAmount),
        createdAt: d.createdAt,
      })),
      total,
      all,
    };
  } catch (e) {
    console.error("Delivery list failed:", e);
    return null;
  }
}

export type DeliveryDetail = {
  id: string;
  number: string;
  trackingCode: string | null;
  farmer: { id: string; fullName: string; code: string };
  recordedBy: string;
  litres: number;
  grade: Grade | null;
  pricePerLitre: number | null;
  total: number | null;
  status: string;
  rejectionReason: string | null;
  createdAt: Date;
  readings: Readings;
  assessment: Assessment[];
  limiting: string[];
  profile: { name: string; version: number; rules: GradingRules } | null;
  recordedById: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  events: { id: string; toStatus: string; createdAt: Date; actor: string | null; note: string | null }[];
};

export async function getDelivery(session: Session, id: string): Promise<DeliveryDetail | null> {
  try {
    const d = await db.delivery.findFirst({
      where: { id, ...farmerScope(session) },
      include: {
        farmer: { select: { id: true, fullName: true, code: true } },
        recordedBy: { select: { name: true } },
        approvedBy: { select: { name: true } },
        gradingProfile: true,
        events: { orderBy: { createdAt: "asc" }, select: { id: true, toStatus: true, createdAt: true, actorId: true, note: true } },
      },
    });
    if (!d) return null;
    const events = d.events as { id: string; toStatus: string; createdAt: Date; actorId: string | null; note: string | null }[];
    const actorIds = [...new Set(events.map((e) => e.actorId).filter((x): x is string => !!x && x !== "system"))];
    const users = actorIds.length ? ((await db.user.findMany({ where: { id: { in: actorIds }, organizationId: session.organizationId }, select: { id: true, name: true } })) as { id: string; name: string }[]) : [];
    const names = new Map([...users.map((u) => [u.id, u.name] as const), ...(await bankActorNames(events.map((e) => e.actorId)))]);
    const m = (d.measurements ?? {}) as { readings?: Readings; assessment?: Assessment[]; limiting?: string[] };
    let profile: DeliveryDetail["profile"] = null;
    if (d.gradingProfile) {
      try {
        profile = { name: d.gradingProfile.name, version: d.gradingProfile.version, rules: parseRules(d.gradingProfile.rules) };
      } catch {
        profile = null; // damaged rules: still show the delivery, just not the thresholds
      }
    }
    return {
      id: d.id,
      number: d.number,
      trackingCode: d.trackingCode ?? null,
      farmer: d.farmer,
      recordedBy: d.recordedBy.name,
      litres: Number(d.litres),
      grade: d.grade && (GRADES as readonly string[]).includes(d.grade) ? d.grade : null,
      pricePerLitre: d.pricePerLitre === null ? null : Number(d.pricePerLitre),
      total: d.totalAmount === null ? null : Number(d.totalAmount),
      status: d.status,
      rejectionReason: d.rejectionReason,
      createdAt: d.createdAt,
      readings: m.readings ?? {},
      assessment: m.assessment ?? [],
      limiting: m.limiting ?? [],
      profile,
      recordedById: d.recordedById,
      approvedBy: d.approvedBy?.name ?? null,
      approvedAt: d.approvedAt,
      events: events.map((e) => ({ id: e.id, toStatus: e.toStatus, createdAt: e.createdAt, actor: e.actorId === "system" ? null : (e.actorId && names.get(e.actorId)) || null, note: e.note })),
    };
  } catch (e) {
    console.error("Delivery lookup failed:", e);
    return null;
  }
}

export type ApprovalRow = {
  id: string;
  number: string;
  farmer: string;
  litres: number;
  grade: Grade | null;
  total: number | null;
  recordedBy: string;
  own: boolean;
  createdAt: Date;
};

type DbApproval = { id: string; number: string; litres: unknown; grade: Grade | null; totalAmount: unknown; recordedById: string; createdAt: Date; farmer: { fullName: string }; recordedBy: { name: string } };

/** What a manager has to act on: prices waiting for a decision (oldest first) and deliveries waiting for a price. */
export async function listApprovals(session: Session): Promise<{ pending: ApprovalRow[]; unpriced: ApprovalRow[] } | null> {
  const scope = farmerScope(session);
  const select = { id: true, number: true, litres: true, grade: true, totalAmount: true, recordedById: true, createdAt: true, farmer: { select: { fullName: true } }, recordedBy: { select: { name: true } } };
  const map = (rows: DbApproval[]): ApprovalRow[] =>
    rows.map((d) => ({
      id: d.id,
      number: d.number,
      farmer: d.farmer.fullName,
      litres: Number(d.litres),
      grade: d.grade,
      total: d.totalAmount === null ? null : Number(d.totalAmount),
      recordedBy: d.recordedBy.name,
      own: d.recordedById === session.userId,
      createdAt: d.createdAt,
    }));
  try {
    const [pending, unpriced] = await Promise.all([
      db.delivery.findMany({ where: { ...scope, status: "PENDING_APPROVAL" }, orderBy: { createdAt: "asc" }, take: 50, select }),
      db.delivery.findMany({ where: { ...scope, status: "GRADED" }, orderBy: { createdAt: "asc" }, take: 50, select }),
    ]);
    return { pending: map(pending as DbApproval[]), unpriced: map(unpriced as DbApproval[]) };
  } catch (e) {
    console.error("Approvals list failed:", e);
    return null;
  }
}
