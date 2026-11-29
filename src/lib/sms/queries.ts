import { db } from "@/lib/db";
import type { Session } from "@/lib/auth/session";
import { maskPhone } from "@/lib/phone";

export const SMS_PAGE_SIZE = 25;
export type SmsRow = { id: string; createdAt: Date; phone: string; body: string; status: string; error: string | null; deliveryId: string | null; number: string | null };

/** The SMS log for the organisation (and centre, for centre staff). Numbers are shown masked. */
export async function listSms(session: Session, page: number) {
  const where = { organizationId: session.organizationId, ...(session.centerId ? { delivery: { centerId: session.centerId } } : {}) };
  try {
    const [rows, total] = await Promise.all([
      db.smsMessage.findMany({ where, orderBy: { createdAt: "desc" }, skip: (Math.max(1, page) - 1) * SMS_PAGE_SIZE, take: SMS_PAGE_SIZE, include: { delivery: { select: { number: true } } } }),
      db.smsMessage.count({ where }),
    ]);
    type R = { id: string; createdAt: Date; toPhone: string; body: string; status: string; error: string | null; deliveryId: string | null; delivery: { number: string } | null };
    return {
      total,
      rows: (rows as R[]).map<SmsRow>((r) => ({ id: r.id, createdAt: r.createdAt, phone: maskPhone(r.toPhone), body: r.body, status: r.status, error: r.error, deliveryId: r.deliveryId, number: r.delivery?.number ?? null })),
    };
  } catch (e) {
    console.error("SMS log query failed:", e);
    return null;
  }
}
