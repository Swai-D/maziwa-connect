"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import { farmerScope } from "@/lib/farmers/queries";
import { priceDelivery } from "@/lib/pricing";
import { dispatchPayment, retryPayment, type Dispatched, type Hold } from "@/lib/bank/dispatch";
import { deliverSms, queueSms } from "@/lib/sms/service";
import { notifyBank } from "@/lib/bank/notify";
import type { Key } from "@/i18n";
import { getSetup } from "./queries";
import { approvalCheck, canTransition } from "./state";

export type DecisionResult = { ok: true; hold?: Hold } | { ok: false; error: Key };

const HOLD_KEY: Record<Hold, Key> = {
  noBank: "approvals.hold.noBank",
  noConsent: "approvals.hold.noConsent",
  noAccount: "approvals.hold.noAccount",
  state: "approvals.hold.state",
};

const E = {
  notFound: "approvals.err.notFound",
  stale: "approvals.err.stale",
  own: "approvals.err.own",
  role: "approvals.err.role",
  reason: "approvals.err.reason",
  noPrice: "approvals.err.noPrice",
  server: "approvals.err.server",
} as const satisfies Record<string, Key>;

type Row = { id: string; number: string; status: string; recordedById: string; grade: string | null; litres: unknown; totalAmount: unknown };

async function load(sessionOrg: { organizationId: string; centerId: string | null }, id: unknown): Promise<Row | null> {
  if (typeof id !== "string" || !id) return null;
  return (await db.delivery.findFirst({
    where: { id, ...farmerScope(sessionOrg as never) },
    select: { id: true, number: true, status: true, recordedById: true, grade: true, litres: true, totalAmount: true },
  })) as Row | null;
}

/** Move one delivery from one status to the next. The update only succeeds if the delivery is STILL in
 *  the status we saw, so two managers clicking at once cannot both decide it. */
async function move(
  tx: Tx,
  s: { organizationId: string; userId: string },
  d: Row,
  to: "APPROVED" | "REJECTED" | "PENDING_APPROVAL",
  data: Record<string, unknown>,
  audit: { action: string; note?: string; extra?: Record<string, { old: unknown; new: unknown }> },
): Promise<boolean> {
  const from = d.status; // the status we saw, kept for the history lines below
  const res = await tx.delivery.updateMany({ where: { id: d.id, organizationId: s.organizationId, status: from as never }, data: { status: to, ...data } });
  if (res.count !== 1) return false;
  await tx.deliveryEvent.create({ data: { deliveryId: d.id, fromStatus: from as never, toStatus: to, actorId: s.userId, note: audit.note ?? null } });
  await recordAudit(tx, {
    organizationId: s.organizationId,
    actorId: s.userId,
    action: audit.action,
    entity: "Delivery",
    entityId: d.id,
    label: d.number,
    changes: { status: { old: from, new: to }, ...(audit.extra ?? {}) },
  });
  return true;
}

export async function approveDelivery(id: unknown): Promise<DecisionResult> {
  const session = await requireSection("approvals");
  try {
    const d = await load(session, id);
    if (!d) return { ok: false, error: E.notFound };
    if (d.status !== "PENDING_APPROVAL" || !canTransition("PENDING_APPROVAL", "APPROVED", "manager")) return { ok: false, error: E.stale };
    const check = approvalCheck(session, d.recordedById);
    if (check !== "ok") return { ok: false, error: check === "own" ? E.own : E.role };
    if (d.totalAmount === null) return { ok: false, error: E.noPrice };

    // Approve and send to the bank in ONE transaction: either both are saved or neither.
    // If the bank cannot be reached yet (no bank, no consent, no account), the delivery stays Approved and says why.
    let smsId: string | null = null;
    const out: Dispatched | null = await db.$transaction(async (tx: Tx): Promise<Dispatched | null> => {
      const done = await move(tx, session, d, "APPROVED", { approvedById: session.userId, approvedAt: new Date() }, { action: "APPROVE" });
      if (!done) return null;
      smsId = await queueSms(tx, { organizationId: session.organizationId, deliveryId: d.id, kind: "approved" }); // the farmer is told it was approved
      return dispatchPayment(tx, { organizationId: session.organizationId, actorId: session.userId, deliveryId: d.id });
    });
    if (!out) return { ok: false, error: E.stale };
    revalidateAll(d.id);
    const text = smsId;
    after(() => deliverSms(text));
    if (!out.ok) return { ok: true, hold: out.hold };
    const { clientId, paymentId } = out;
    after(() => notifyBank(clientId, paymentId)); // webhook after the answer is sent; failures only go to the log
    return { ok: true };
  } catch (e) {
    console.error("Approve failed:", e);
    return { ok: false, error: E.server };
  }
}

export async function rejectDelivery(id: unknown, reason: unknown): Promise<DecisionResult> {
  const session = await requireSection("approvals");
  const text = String(reason ?? "").replace(/\s+/g, " ").trim();
  if (text.length < 3 || text.length > 300) return { ok: false, error: E.reason };
  try {
    const d = await load(session, id);
    if (!d) return { ok: false, error: E.notFound };
    if (d.status !== "PENDING_APPROVAL" || !canTransition("PENDING_APPROVAL", "REJECTED", "manager")) return { ok: false, error: E.stale };
    if (approvalCheck(session, d.recordedById) === "role") return { ok: false, error: E.role };

    const done = await db.$transaction((tx: Tx) =>
      move(tx, session, d, "REJECTED", { rejectionReason: text }, { action: "REJECT", note: text, extra: { rejectionReason: { old: null, new: text } } }),
    );
    if (!done) return { ok: false, error: E.stale };
    revalidateAll(d.id);
    return { ok: true };
  } catch (e) {
    console.error("Reject failed:", e);
    return { ok: false, error: E.server };
  }
}

/** A delivery saved without a price (no price list yet) gets today's price and goes to approval. */
export async function applyPrice(id: unknown): Promise<DecisionResult> {
  const session = await requireSection("approvals");
  try {
    const d = await load(session, id);
    if (!d) return { ok: false, error: E.notFound };
    if (d.status !== "GRADED" || !canTransition("GRADED", "PENDING_APPROVAL", "manager")) return { ok: false, error: E.stale };
    const setup = await getSetup(session.organizationId);
    const price = setup && d.grade ? (setup.prices as Record<string, number | null>)[d.grade] ?? null : null;
    if (price === null) return { ok: false, error: E.noPrice };
    const total = priceDelivery(Number(d.litres), price);

    const done = await db.$transaction((tx: Tx) =>
      move(tx, session, d, "PENDING_APPROVAL", { pricePerLitre: price, totalAmount: total }, { action: "PRICE", extra: { pricePerLitre: { old: null, new: price }, totalAmount: { old: null, new: total } } }),
    );
    if (!done) return { ok: false, error: E.stale };
    revalidateAll(d.id);
    return { ok: true };
  } catch (e) {
    console.error("Pricing failed:", e);
    return { ok: false, error: E.server };
  }
}

/** Send an approved delivery that is still waiting (for example the farmer's consent arrived later). */
export async function sendToBank(id: unknown): Promise<DecisionResult> {
  const session = await requireSection("approvals");
  try {
    const d = await load(session, id);
    if (!d) return { ok: false, error: E.notFound };
    if (d.status !== "APPROVED") return { ok: false, error: E.stale };
    if (approvalCheck(session, d.recordedById) === "role") return { ok: false, error: E.role };
    const out: Dispatched = await db.$transaction((tx: Tx) => dispatchPayment(tx, { organizationId: session.organizationId, actorId: session.userId, deliveryId: d.id }));
    if (!out.ok) return { ok: false, error: HOLD_KEY[out.hold] };
    after(() => notifyBank(out.clientId, out.paymentId));
    revalidateAll(d.id);
    return { ok: true };
  } catch (e) {
    console.error("Send to bank failed:", e);
    return { ok: false, error: E.server };
  }
}

/** Put a failed payment back with the bank. */
export async function retryFailedPayment(id: unknown): Promise<DecisionResult> {
  const session = await requireSection("approvals");
  try {
    const d = await load(session, id);
    if (!d) return { ok: false, error: E.notFound };
    if (d.status !== "FAILED") return { ok: false, error: E.stale };
    if (approvalCheck(session, d.recordedById) === "role") return { ok: false, error: E.role };
    const out: Dispatched = await db.$transaction((tx: Tx) => retryPayment(tx, { organizationId: session.organizationId, actorId: session.userId, deliveryId: d.id }));
    if (!out.ok) return { ok: false, error: HOLD_KEY[out.hold] };
    after(() => notifyBank(out.clientId, out.paymentId));
    revalidateAll(d.id);
    return { ok: true };
  } catch (e) {
    console.error("Retry failed:", e);
    return { ok: false, error: E.server };
  }
}

function revalidateAll(id: string) {
  revalidatePath("/approvals");
  revalidatePath("/deliveries");
  revalidatePath(`/deliveries/${id}`);
  revalidatePath("/dashboard");
}
