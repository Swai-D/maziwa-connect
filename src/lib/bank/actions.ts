"use server";

import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import type { Key } from "@/i18n";
import { deliverSms } from "@/lib/sms/service";
import { isBankAction, type BankAction } from "./payment-state";
import { decidePayment } from "./service";

export type BankPortalResult = { ok: true } | { ok: false; error: Key };

const E = {
  forbidden: "payments.err.forbidden",
  notFound: "payments.err.notFound",
  action: "payments.err.action",
  input: "payments.err.input",
  stale: "payments.err.stale",
  server: "payments.err.server",
} as const satisfies Record<string, Key>;

/** Apply a bank decision in the portal, using the same state transitions as the Bank API. */
export async function decidePaymentInPortal(id: unknown, action: unknown, value?: unknown): Promise<BankPortalResult> {
  const session = await requireSection("payments");
  if (session.role !== "BANK_OFFICER") return { ok: false, error: E.forbidden };
  if (typeof id !== "string" || !id) return { ok: false, error: E.notFound };
  if (typeof action !== "string" || !isBankAction(action)) return { ok: false, error: E.action };

  const decision = action as BankAction;
  const body =
    decision === "paid"
      ? { reference: value }
      : decision === "reject" || decision === "fail"
        ? { reason: value }
        : {};

  try {
    const request = await db.paymentRequest.findFirst({
      where: { id, delivery: { is: { organizationId: session.organizationId } } },
      select: { bankClient: { select: { id: true, name: true, organizationId: true, kind: true } } },
    });
    if (!request || request.bankClient.organizationId !== session.organizationId) return { ok: false, error: E.notFound };
    if (request.bankClient.kind === "AGGREGATOR") return { ok: false, error: E.forbidden }; // paid by the mobile-money rail, not by a bank officer

    const result = await decidePayment(
      { id: request.bankClient.id, name: request.bankClient.name, organizationId: request.bankClient.organizationId },
      id,
      decision,
      body,
      randomUUID(),
      session.userId,
    );
    if (result.status !== 200) {
      if (result.status === 404) return { ok: false, error: E.notFound };
      if (result.status === 409) return { ok: false, error: E.stale };
      if (result.status === 400 || result.status === 422) return { ok: false, error: E.input };
      return { ok: false, error: E.server };
    }

    if (result.smsId) after(() => deliverSms(result.smsId!));
    revalidatePath("/payments");
    revalidatePath("/approvals");
    revalidatePath("/deliveries");
    revalidatePath(`/deliveries/${id}`);
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (e) {
    console.error("Bank portal decision failed:", e);
    return { ok: false, error: E.server };
  }
}
