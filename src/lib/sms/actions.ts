"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import type { Key } from "@/i18n";
import { deliverSms } from "./service";

export type ResendResult = { ok: true } | { ok: false; error: Key };

/** Put a failed message back in the queue and send it again. */
export async function resendSms(id: unknown): Promise<ResendResult> {
  const session = await requireSection("sms");
  if (typeof id !== "string" || !id) return { ok: false, error: "sms.err.notFound" };
  try {
    const ok = await db.$transaction(async (tx: Tx) => {
      const m = (await tx.smsMessage.findFirst({
        where: { id, organizationId: session.organizationId, status: "FAILED", ...(session.centerId ? { delivery: { centerId: session.centerId } } : {}) },
        select: { id: true, reference: true },
      })) as { id: string; reference: string | null } | null;
      if (!m) return false;
      const r = await tx.smsMessage.updateMany({ where: { id, organizationId: session.organizationId, status: "FAILED" }, data: { status: "QUEUED", sentAt: null, error: null } });
      if (r.count !== 1) return false;
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "SMS_RESEND", entity: "SmsMessage", entityId: id, label: m.reference ?? undefined, changes: { status: { old: "FAILED", new: "QUEUED" } } });
      return true;
    });
    if (!ok) return { ok: false, error: "sms.err.notFound" };
    after(() => deliverSms(id));
    revalidatePath("/sms");
    return { ok: true };
  } catch (e) {
    console.error("Resend SMS failed:", e);
    return { ok: false, error: "sms.err.server" };
  }
}
