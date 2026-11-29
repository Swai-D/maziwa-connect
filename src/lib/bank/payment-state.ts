import { createHash } from "node:crypto";
import { z } from "zod";
import type { DeliveryStatusKey } from "@/lib/ui/status";

/** What a bank can do to a payment request, and what that does to the delivery. */
export type PaymentStatusKey = "PENDING" | "APPROVED" | "PAID" | "REJECTED" | "FAILED";
export type BankAction = "approve" | "reject" | "paid" | "fail";

export const BANK_ACTIONS: Record<
  BankAction,
  { from: readonly PaymentStatusKey[]; to: PaymentStatusKey; deliveryFrom: readonly DeliveryStatusKey[]; deliveryTo: DeliveryStatusKey; audit: string }
> = {
  approve: { from: ["PENDING"], to: "APPROVED", deliveryFrom: ["SENT_TO_BANK"], deliveryTo: "BANK_APPROVED", audit: "BANK_APPROVE" },
  reject: { from: ["PENDING"], to: "REJECTED", deliveryFrom: ["SENT_TO_BANK"], deliveryTo: "REJECTED", audit: "BANK_REJECT" },
  paid: { from: ["APPROVED"], to: "PAID", deliveryFrom: ["BANK_APPROVED"], deliveryTo: "PAID", audit: "BANK_PAID" },
  fail: { from: ["PENDING", "APPROVED"], to: "FAILED", deliveryFrom: ["SENT_TO_BANK", "BANK_APPROVED"], deliveryTo: "FAILED", audit: "BANK_FAIL" },
};

export function isBankAction(x: string): x is BankAction {
  return Object.prototype.hasOwnProperty.call(BANK_ACTIONS, x);
}

const reason = z.string().trim().min(3).max(300);
const reference = z.string().trim().min(3).max(64).regex(/^[A-Za-z0-9._\/-]+$/);

const bodies = {
  approve: z.object({}).passthrough(),
  reject: z.object({ reason }),
  paid: z.object({ reference }),
  fail: z.object({ reason }),
} as const;

/** Check the JSON a bank sent. Returns the cleaned fields or the first problem as text. */
export function parseActionBody(action: BankAction, raw: unknown): { ok: true; reason?: string; reference?: string } | { ok: false; message: string } {
  const r = bodies[action].safeParse(raw ?? {});
  if (!r.success) {
    const i = r.error.issues[0];
    return { ok: false, message: `${i.path.join(".") || "body"}: ${i.message}` };
  }
  const d = r.data as { reason?: string; reference?: string };
  return { ok: true, reason: d.reason, reference: d.reference };
}

/** Same JSON with keys sorted, so the same request always gives the same fingerprint. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}

/** Fingerprint of a write request, for idempotency: same key + same fingerprint = replay; same key + different = error. */
export function requestHash(action: BankAction, paymentId: string, body: unknown): string {
  return createHash("sha256").update(`${action}|${paymentId}|${stable(body ?? {})}`).digest("hex");
}

export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,64}$/;
