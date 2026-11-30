import { db, type Tx } from "@/lib/db";
import { queueSms } from "@/lib/sms/service";
import { recordAudit } from "@/lib/audit";
import { decrypt } from "@/lib/crypto";
import { BANK_ACTIONS, IDEMPOTENCY_KEY, parseActionBody, requestHash, type BankAction, type PaymentStatusKey } from "./payment-state";

/** The bank-facing API logic. No HTTP in here, so it can be tested and reused by the demo console. */
export type BankClientCtx = { id: string; organizationId: string; name: string };
export type ApiResult = { status: number; body: unknown; replayed?: boolean; note?: string; /** Text message to send once the answer has gone out. */ smsId?: string | null };

export const apiError = (status: number, code: string, message: string, extra: object = {}): ApiResult => ({
  status,
  body: { error: { code, message, ...extra } },
  note: code,
});

export type PaymentRow = {
  id: string;
  deliveryId: string;
  amount: unknown;
  channel: string;
  status: PaymentStatusKey;
  bankReference: string | null;
  failureReason: string | null;
  sentAt: Date;
  decidedAt: Date | null;
  paidAt: Date | null;
  delivery: { number: string; status: string; farmer: { fullName: string; payoutAccountEnc: string | null } };
};

export const PAYMENT_INCLUDE = {
  delivery: { select: { number: true, status: true, farmer: { select: { fullName: true, payoutAccountEnc: true } } } },
} as const;

/** The JSON a bank sees. The payout account is shown only while there is something left to do
 *  (pending or approved); finished requests carry no account number. */
export function toPaymentJson(p: PaymentRow): Record<string, unknown> {
  let account: string | null = null;
  if ((p.status === "PENDING" || p.status === "APPROVED") && p.delivery.farmer.payoutAccountEnc) {
    try {
      account = decrypt(p.delivery.farmer.payoutAccountEnc);
    } catch {
      account = null; // key changed or data damaged: the bank sees no account rather than a wrong one
    }
  }
  return {
    id: p.id,
    reference: p.delivery.number,
    status: p.status,
    amount: Number(p.amount).toFixed(2),
    currency: "TZS",
    channel: p.channel,
    farmer: { name: p.delivery.farmer.fullName, account },
    created_at: p.sentAt.toISOString(),
    decided_at: p.decidedAt?.toISOString() ?? null,
    paid_at: p.paidAt?.toISOString() ?? null,
    bank_reference: p.bankReference,
    failure_reason: p.failureReason,
  };
}

const STATUSES = ["PENDING", "APPROVED", "PAID", "REJECTED", "FAILED"];

export async function listPayments(client: BankClientCtx, q: { status?: string | null; limit?: string | null; cursor?: string | null }): Promise<ApiResult> {
  if (q.status && !STATUSES.includes(q.status)) return apiError(400, "invalid_status", `status must be one of ${STATUSES.join(", ")}`);
  const n = q.limit === null || q.limit === undefined || q.limit === "" ? 50 : Number(q.limit);
  if (!Number.isInteger(n) || n < 1 || n > 100) return apiError(400, "invalid_limit", "limit must be a whole number from 1 to 100");
  const cursor = q.cursor && /^[A-Za-z0-9_-]{1,40}$/.test(q.cursor) ? q.cursor : null;
  const rows = (await db.paymentRequest.findMany({
    where: { bankClientId: client.id, ...(q.status ? { status: q.status as never } : {}) },
    orderBy: [{ sentAt: "asc" }, { id: "asc" }],
    take: n + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: PAYMENT_INCLUDE,
  })) as PaymentRow[];
  const page = rows.slice(0, n);
  return { status: 200, body: { data: page.map(toPaymentJson), next_cursor: rows.length > n ? page[page.length - 1].id : null } };
}

export async function getPayment(client: BankClientCtx, id: string): Promise<ApiResult> {
  const p = (await db.paymentRequest.findFirst({ where: { id, bankClientId: client.id }, include: PAYMENT_INCLUDE })) as PaymentRow | null;
  return p ? { status: 200, body: toPaymentJson(p) } : apiError(404, "not_found", "Payment request not found");
}

type Stored = { status: number; body: unknown };

/** Approve, reject, mark paid or mark failed. Writes need an Idempotency-Key: the same key with the same
 *  request replays the first answer (a retry can never pay twice); the same key with a different request is refused. */
export async function decidePayment(
  client: BankClientCtx,
  id: string,
  action: BankAction,
  rawBody: unknown,
  idempotencyKey: string | null,
  actorId = `bank:${client.id}`,
): Promise<ApiResult> {
  if (!idempotencyKey) return apiError(400, "idempotency_key_required", "Send an Idempotency-Key header (8 to 64 letters, digits, - or _)");
  if (!IDEMPOTENCY_KEY.test(idempotencyKey)) return apiError(400, "invalid_idempotency_key", "Idempotency-Key must be 8 to 64 letters, digits, - or _");
  const body = parseActionBody(action, rawBody);
  if (!body.ok) return apiError(422, "invalid_request", body.message);
  const hash = requestHash(action, id, rawBody);

  const replay = async (): Promise<ApiResult | null> => {
    const prev = (await db.idempotencyKey.findUnique({ where: { bankClientId_key: { bankClientId: client.id, key: idempotencyKey } } })) as { requestHash: string; response: unknown } | null;
    if (!prev) return null;
    if (prev.requestHash !== hash) return apiError(422, "idempotency_key_reuse", "This Idempotency-Key was already used for a different request");
    const r = prev.response as Stored;
    return { status: r.status, body: r.body, replayed: true, note: "replayed" };
  };

  const seen = await replay();
  if (seen) return seen;

  const a = BANK_ACTIONS[action];
  const actor = actorId;
  let smsId: string | null = null;
  try {
    const out = await db.$transaction(async (tx: Tx): Promise<ApiResult> => {
      const pr = (await tx.paymentRequest.findFirst({ where: { id, bankClientId: client.id }, include: PAYMENT_INCLUDE })) as PaymentRow | null;
      if (!pr) return apiError(404, "not_found", "Payment request not found");
      if (!a.from.includes(pr.status)) return apiError(409, "invalid_state", `A ${pr.status} payment request cannot be ${action === "paid" ? "marked paid" : action === "fail" ? "marked failed" : `${action}d`}`, { current_status: pr.status });

      const now = new Date();
      const upd = await tx.paymentRequest.updateMany({
        where: { id, bankClientId: client.id, status: { in: [...a.from] as never[] } },
        data: {
          status: a.to,
          ...(action === "paid" ? { paidAt: now, bankReference: body.reference } : { decidedAt: now }),
          ...(action === "reject" || action === "fail" ? { failureReason: body.reason } : {}),
        },
      });
      if (upd.count !== 1) return apiError(409, "invalid_state", "The payment request changed while this call was running", { current_status: pr.status });

      const del = await tx.delivery.updateMany({
        where: { id: pr.deliveryId, organizationId: client.organizationId, status: { in: [...a.deliveryFrom] as never[] } },
        data: { status: a.deliveryTo, ...(action === "reject" ? { rejectionReason: body.reason } : {}) },
      });
      // The two records must move together. If they do not, undo everything rather than leave them apart.
      if (del.count !== 1) throw new Error(`Delivery ${pr.delivery.number} is ${pr.delivery.status}, out of step with its payment request`);

      await tx.deliveryEvent.create({
        data: { deliveryId: pr.deliveryId, fromStatus: pr.delivery.status as never, toStatus: a.deliveryTo, actorId: actor, note: body.reason ?? body.reference ?? null },
      });
      await recordAudit(tx, {
        organizationId: client.organizationId,
        actorId: actor,
        action: a.audit,
        entity: "Delivery",
        entityId: pr.deliveryId,
        label: pr.delivery.number,
        changes: { status: { old: pr.delivery.status, new: a.deliveryTo }, ...(body.reference ? { bankReference: { old: null, new: body.reference } } : {}), ...(body.reason ? { reason: { old: null, new: body.reason } } : {}) },
      });

      // The farmer hears about a payment in the same transaction that records it (sent after the answer goes out).
      smsId = action === "paid" ? await queueSms(tx, { organizationId: client.organizationId, deliveryId: pr.deliveryId, kind: "paid" }) : null;

      const fresh = (await tx.paymentRequest.findFirst({ where: { id }, include: PAYMENT_INCLUDE })) as PaymentRow;
      const result: ApiResult = { status: 200, body: toPaymentJson(fresh) };
      await tx.idempotencyKey.create({ data: { bankClientId: client.id, key: idempotencyKey, requestHash: hash, response: JSON.parse(JSON.stringify({ status: result.status, body: result.body })) } });
      return result;
    });
    // Two identical requests at once: the second finds the first already done (409). If the first stored its
    // answer under the same key, replay that answer instead of reporting a conflict.
    if (out.status === 409) {
      const again = await replay();
      if (again) return again;
    }
    return out.status === 200 ? { ...out, smsId } : out;
  } catch (e) {
    // Two identical requests at the same moment: the loser's work is rolled back and it replays the winner's answer.
    if ((e as { code?: string }).code === "P2002") {
      const again = await replay();
      if (again) return again;
    }
    console.error("Bank action failed:", e);
    return apiError(500, "server_error", "Something went wrong. Nothing was changed; it is safe to retry with the same Idempotency-Key");
  }
}
