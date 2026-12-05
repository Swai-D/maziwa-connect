import type { Tx } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { getPayoutConfig } from "@/lib/settings/store";
import { configProblem } from "@/lib/payouts/core";
import { ensureAggregatorClient } from "@/lib/payouts/service";

/** Sending an approved delivery to the bank as a payment request (and retrying a failed one).
 *  Runs inside the caller's transaction, so "approved" and "sent" are saved together or not at all. */
export type Hold = "noBank" | "noConsent" | "noAccount" | "state";
export type Dispatched = { ok: true; paymentId: string; clientId: string; viaAggregator: boolean } | { ok: false; hold: Hold };

type Args = { organizationId: string; actorId: string; deliveryId: string };

export async function dispatchPayment(tx: Tx, a: Args): Promise<Dispatched> {
  const d = (await tx.delivery.findFirst({
    where: { id: a.deliveryId, organizationId: a.organizationId },
    select: { number: true, status: true, totalAmount: true, farmer: { select: { consentAt: true, payoutAccountEnc: true, payoutChannel: true } } },
  })) as { number: string; status: string; totalAmount: unknown; farmer: { consentAt: Date | null; payoutAccountEnc: string | null; payoutChannel: "MOBILE_MONEY" | "BANK_ACCOUNT" } } | null;
  if (!d || d.status !== "APPROVED" || d.totalAmount === null) return { ok: false, hold: "state" };
  const existing = await tx.paymentRequest.findFirst({ where: { deliveryId: a.deliveryId }, select: { id: true } });
  if (existing) return { ok: false, hold: "state" };

  // Mobile-money farmers are paid through the aggregator when it is switched on; everyone else goes to a bank.
  const payout = await getPayoutConfig(a.organizationId);
  const viaAggregator = d.farmer.payoutChannel === "MOBILE_MONEY" && payout.mode !== null && configProblem(payout) === null;
  const client = viaAggregator
    ? await ensureAggregatorClient(tx, a.organizationId)
    : ((await tx.bankClient.findFirst({ where: { organizationId: a.organizationId, active: true, kind: "BANK" }, orderBy: { createdAt: "asc" }, select: { id: true } })) as { id: string } | null);
  if (!client) return { ok: false, hold: "noBank" };
  // Payment details only go to a bank with the farmer's consent, and only if there is somewhere to pay.
  if (!d.farmer.consentAt) return { ok: false, hold: "noConsent" };
  if (!d.farmer.payoutAccountEnc) return { ok: false, hold: "noAccount" };

  const moved = await tx.delivery.updateMany({ where: { id: a.deliveryId, organizationId: a.organizationId, status: "APPROVED" }, data: { status: "SENT_TO_BANK" } });
  if (moved.count !== 1) return { ok: false, hold: "state" };
  const pr = (await tx.paymentRequest.create({
    data: { deliveryId: a.deliveryId, bankClientId: client.id, amount: d.totalAmount as never, channel: d.farmer.payoutChannel },
    select: { id: true },
  })) as { id: string };
  await tx.deliveryEvent.create({ data: { deliveryId: a.deliveryId, fromStatus: "APPROVED", toStatus: "SENT_TO_BANK", actorId: a.actorId, note: "payment_request" } });
  await recordAudit(tx, {
    organizationId: a.organizationId,
    actorId: a.actorId,
    action: "SEND_TO_BANK",
    entity: "Delivery",
    entityId: a.deliveryId,
    label: d.number,
    changes: { status: { old: "APPROVED", new: "SENT_TO_BANK" } },
  });
  return { ok: true, paymentId: pr.id, clientId: client.id, viaAggregator };
}

/** A failed payment goes back to the bank as the same request (one request per delivery, one history). */
export async function retryPayment(tx: Tx, a: Args): Promise<Dispatched> {
  const pr = (await tx.paymentRequest.findFirst({ where: { deliveryId: a.deliveryId, delivery: { organizationId: a.organizationId } }, select: { id: true, status: true, bankClientId: true, bankClient: { select: { kind: true } }, delivery: { select: { number: true, status: true } } } })) as {
    id: string;
    status: string;
    bankClientId: string;
    bankClient: { kind: string };
    delivery: { number: string; status: string };
  } | null;
  if (!pr || pr.status !== "FAILED" || pr.delivery.status !== "FAILED") return { ok: false, hold: "state" };
  const client = await tx.bankClient.findFirst({ where: { id: pr.bankClientId, active: true }, select: { id: true } });
  if (!client) return { ok: false, hold: "noBank" };

  const p = await tx.paymentRequest.updateMany({ where: { id: pr.id, status: "FAILED" }, data: { status: "PENDING", providerStatus: null, provider: null, failureReason: null, decidedAt: null, paidAt: null, bankReference: null, sentAt: new Date() } });
  const d = await tx.delivery.updateMany({ where: { id: a.deliveryId, organizationId: a.organizationId, status: "FAILED" }, data: { status: "SENT_TO_BANK" } });
  if (p.count !== 1 || d.count !== 1) throw new Error("Retry lost a race");
  await tx.deliveryEvent.create({ data: { deliveryId: a.deliveryId, fromStatus: "FAILED", toStatus: "SENT_TO_BANK", actorId: a.actorId, note: "payment_request" } });
  await recordAudit(tx, {
    organizationId: a.organizationId,
    actorId: a.actorId,
    action: "RETRY_PAYMENT",
    entity: "Delivery",
    entityId: a.deliveryId,
    label: pr.delivery.number,
    changes: { status: { old: "FAILED", new: "SENT_TO_BANK" } },
  });
  return { ok: true, paymentId: pr.id, clientId: pr.bankClientId, viaAggregator: pr.bankClient.kind === "AGGREGATOR" };
}
