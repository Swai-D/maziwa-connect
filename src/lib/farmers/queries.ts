import { db } from "@/lib/db";
import type { Session } from "@/lib/auth/session";
import { decrypt } from "@/lib/crypto";
import { maskAccount } from "@/lib/phone";

export const PAGE_SIZE = 15;

/** Everyone sees their organisation; a center-bound user sees only their own center's farmers. */
export function farmerScope(session: Session) {
  return { organizationId: session.organizationId, ...(session.centerId ? { centerId: session.centerId } : {}) };
}

export type FarmerRow = {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  payoutChannel: "MOBILE_MONEY" | "BANK_ACCOUNT";
  locale: string;
  consent: boolean;
  deliveries: number;
};

type DbFarmer = {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  payoutChannel: "MOBILE_MONEY" | "BANK_ACCOUNT";
  locale: string;
  consentAt: Date | null;
  _count: { deliveries: number };
};

export async function listFarmers(
  session: Session,
  opts: { q: string; page: number },
): Promise<{ rows: FarmerRow[]; total: number; all: number } | null> {
  const q = opts.q.trim();
  const digits = q.replace(/\D/g, "");
  const scope = farmerScope(session);
  const where = q
    ? {
        ...scope,
        OR: [
          { fullName: { contains: q, mode: "insensitive" as const } },
          { code: { contains: q, mode: "insensitive" as const } },
          ...(digits.length >= 3 ? [{ phone: { contains: digits.replace(/^0/, "") } }] : []),
        ],
      }
    : scope;
  try {
    const [rows, total, all] = await Promise.all([
      db.farmer.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (Math.max(1, opts.page) - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          code: true,
          fullName: true,
          phone: true,
          payoutChannel: true,
          locale: true,
          consentAt: true,
          _count: { select: { deliveries: true } },
        },
      }),
      db.farmer.count({ where }),
      db.farmer.count({ where: scope }),
    ]);
    return {
      rows: (rows as DbFarmer[]).map((f) => ({
        id: f.id,
        code: f.code,
        fullName: f.fullName,
        phone: f.phone,
        payoutChannel: f.payoutChannel,
        locale: f.locale,
        consent: f.consentAt !== null,
        deliveries: f._count.deliveries,
      })),
      total,
      all,
    };
  } catch (e) {
    console.error("Farmer list failed:", e);
    return null;
  }
}

export type FarmerDetail = FarmerRow & {
  consentAt: Date | null;
  /** Separate consent to share a credit-readiness profile with banks. */
  creditConsent: boolean;
  creditConsentAt: Date | null;
  /** Separate consent to share herd and delivery data with insurers. */
  insuranceConsent: boolean;
  insuranceConsentAt: Date | null;
  /** Separate consent to use de-identified data for analysis and model improvement. */
  analysisConsent: boolean;
  analysisConsentAt: Date | null;
  createdAt: Date;
  payoutHint: string | null; // "••••1234": never the full account
  recent: { id: string; number: string; litres: number; status: string; createdAt: Date }[];
  history: { id: string; action: string; actor: string; createdAt: Date; fields: string[] }[];
};

export async function getFarmer(session: Session, id: string): Promise<FarmerDetail | null> {
  try {
    const f = await db.farmer.findFirst({
      where: { id, ...farmerScope(session) },
      include: {
        _count: { select: { deliveries: true } },
        deliveries: {
          orderBy: { createdAt: "desc" },
          take: 8,
          select: { id: true, number: true, litres: true, status: true, createdAt: true },
        },
      },
    });
    if (!f) return null;
    const logs = (await db.auditLog.findMany({
      where: { organizationId: session.organizationId, entity: "Farmer", entityId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
    })) as { id: string; action: string; actorId: string | null; createdAt: Date; meta: unknown }[];
    const actorIds = [...new Set(logs.map((l) => l.actorId).filter((x): x is string => !!x))];
    const users = actorIds.length
      ? ((await db.user.findMany({ where: { id: { in: actorIds }, organizationId: session.organizationId }, select: { id: true, name: true } })) as { id: string; name: string }[])
      : [];
    const names = new Map(users.map((u) => [u.id, u.name]));

    let payoutHint: string | null = null;
    if (f.payoutAccountEnc) {
      try {
        payoutHint = maskAccount(decrypt(f.payoutAccountEnc));
      } catch {
        payoutHint = "••••"; // key changed or data damaged: show that something is stored, nothing more
      }
    }
    return {
      id: f.id,
      code: f.code,
      fullName: f.fullName,
      phone: f.phone,
      payoutChannel: f.payoutChannel,
      locale: f.locale,
      consent: f.consentAt !== null,
      deliveries: f._count.deliveries,
      consentAt: f.consentAt,
      creditConsent: f.creditConsentAt !== null,
      creditConsentAt: f.creditConsentAt,
      insuranceConsent: f.insuranceConsentAt !== null,
      insuranceConsentAt: f.insuranceConsentAt,
      analysisConsent: f.analysisConsentAt !== null,
      analysisConsentAt: f.analysisConsentAt,
      createdAt: f.createdAt,
      payoutHint,
      recent: (f.deliveries as { id: string; number: string; litres: unknown; status: string; createdAt: Date }[]).map((d) => ({
        id: d.id,
        number: d.number,
        litres: Number(d.litres),
        status: d.status,
        createdAt: d.createdAt,
      })),
      history: logs.map((l) => ({
        id: l.id,
        action: l.action,
        actor: (l.actorId && names.get(l.actorId)) || "—",
        createdAt: l.createdAt,
        fields: l.meta && typeof l.meta === "object" ? Object.keys(l.meta as object) : [],
      })),
    };
  } catch (e) {
    console.error("Farmer lookup failed:", e);
    return null;
  }
}
