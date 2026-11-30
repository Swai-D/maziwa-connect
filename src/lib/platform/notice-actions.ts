"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSession } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import type { Key } from "@/i18n";
import { validateNotice, type NoticeInput } from "./billing";

export type NoticeResult = { ok: true } | { ok: false; error: Key };

const MAX_PENDING = 5;

/** A shop's administrator tells the platform "we have paid". Allowed in the read-only period too (that is when it matters). */
export async function sendPaymentNotice(raw: Record<string, unknown>): Promise<NoticeResult> {
  const session = await requireSession({ readsOnly: true }); // not a read, but it must work while the shop is read-only
  if (session.role !== "ADMIN") return { ok: false, error: "subscription.err.role" };
  const v = validateNotice((raw ?? {}) as unknown as NoticeInput);
  if (!v.ok) return v;
  try {
    // A few open messages are enough; this stops a stuck button from filling the platform's inbox.
    if ((await db.paymentNotice.count({ where: { organizationId: session.organizationId, status: "PENDING" } })) >= MAX_PENDING) return { ok: false, error: "subscription.err.tooMany" };
    await db.$transaction(async (tx: Tx) => {
      const n = (await tx.paymentNotice.create({ data: { organizationId: session.organizationId, sentById: session.userId, ...v.value }, select: { id: true } })) as { id: string };
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "PAYMENT_NOTICE_SEND", entity: "PaymentNotice", entityId: n.id, label: v.value.reference ?? undefined, changes: null });
    });
    revalidatePath("/subscription");
    return { ok: true };
  } catch (e) {
    console.error("Payment notice failed:", e);
    return { ok: false, error: "subscription.err.server" };
  }
}
