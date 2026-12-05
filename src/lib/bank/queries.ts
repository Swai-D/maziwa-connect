import { db } from "@/lib/db";
import type { Session } from "@/lib/auth/session";
import { farmerScope } from "@/lib/farmers/queries";
import type { Hold } from "./dispatch";

export type PaymentListRow = {
  id: string;
  deliveryId: string;
  number: string;
  farmer: string;
  amount: number;
  status: string;
  bank: string;
  sentAt: Date;
  bankReference: string | null;
  failureReason: string | null;
  viaAggregator: boolean;
  waiting: boolean;
};
export type HeldRow = { id: string; number: string; farmer: string; amount: number; why: Hold | null };

/** Payment requests for the organisation, plus approved deliveries still waiting to be sent and why. */
export async function listPaymentsPage(session: Session) {
  const scope = farmerScope(session as never);
  try {
    const [rows, held, bank] = await Promise.all([
      db.paymentRequest.findMany({
        where: { delivery: scope },
        orderBy: { sentAt: "desc" },
        take: 100,
        include: { bankClient: { select: { name: true, kind: true } }, delivery: { select: { id: true, number: true, farmer: { select: { fullName: true } } } } },
      }),
      db.delivery.findMany({
        where: { ...scope, status: "APPROVED", paymentRequest: { is: null } },
        orderBy: { createdAt: "asc" },
        take: 50,
        select: { id: true, number: true, totalAmount: true, farmer: { select: { fullName: true, consentAt: true, payoutAccountEnc: true } } },
      }),
      db.bankClient.count({ where: { organizationId: session.organizationId, active: true, kind: "BANK" } }),
    ]);
    type R = { id: string; amount: unknown; status: string; sentAt: Date; bankReference: string | null; failureReason: string | null; providerStatus: string | null; bankClient: { name: string; kind: string }; delivery: { id: string; number: string; farmer: { fullName: string } } };
    type H = { id: string; number: string; totalAmount: unknown; farmer: { fullName: string; consentAt: Date | null; payoutAccountEnc: string | null } };
    return {
      rows: (rows as R[]).map<PaymentListRow>((r) => ({
        id: r.id,
        deliveryId: r.delivery.id,
        number: r.delivery.number,
        farmer: r.delivery.farmer.fullName,
        amount: Number(r.amount),
        status: r.status,
        bank: r.bankClient.name,
        sentAt: r.sentAt,
        bankReference: r.bankReference,
        failureReason: r.failureReason,
        viaAggregator: r.bankClient.kind === "AGGREGATOR",
        waiting: r.bankClient.kind === "AGGREGATOR" && (r.status === "PENDING" || r.status === "APPROVED") && r.providerStatus !== null && r.providerStatus !== "FAILED",
      })),
      held: (held as H[]).map<HeldRow>((d) => ({
        id: d.id,
        number: d.number,
        farmer: d.farmer.fullName,
        amount: Number(d.totalAmount ?? 0),
        why: bank === 0 ? "noBank" : !d.farmer.consentAt ? "noConsent" : !d.farmer.payoutAccountEnc ? "noAccount" : null,
      })),
    };
  } catch (e) {
    console.error("Payments query failed:", e);
    return null;
  }
}

export type BankClientRow = { id: string; name: string; active: boolean; webhookUrl: string | null; hasSecret: boolean; createdAt: Date };
export type ApiLogRow = { id: string; createdAt: Date; direction: string; method: string; path: string; status: number; ok: boolean; durationMs: number; note: string | null; bank: string | null };

export async function getBankApiPage(session: Session) {
  const org = session.organizationId;
  try {
    const [clients, logs] = await Promise.all([
      db.bankClient.findMany({ where: { organizationId: org, kind: "BANK" }, orderBy: { createdAt: "asc" } }),
      db.bankApiLog.findMany({ where: { organizationId: org }, orderBy: { createdAt: "desc" }, take: 40 }),
    ]);
    type C = { id: string; name: string; active: boolean; webhookUrl: string | null; webhookSecretEnc: string | null; createdAt: Date };
    type L = { id: string; createdAt: Date; direction: string; method: string; path: string; status: number; ok: boolean; durationMs: number; note: string | null; bankClientId: string | null };
    const names = new Map((clients as C[]).map((c) => [c.id, c.name]));
    return {
      clients: (clients as C[]).map<BankClientRow>((c) => ({ id: c.id, name: c.name, active: c.active, webhookUrl: c.webhookUrl, hasSecret: !!c.webhookSecretEnc, createdAt: c.createdAt })),
      logs: (logs as L[]).map<ApiLogRow>((l) => ({ ...l, bank: l.bankClientId ? (names.get(l.bankClientId) ?? null) : null })),
    };
  } catch (e) {
    console.error("Bank API page query failed:", e);
    return null;
  }
}
