"use server";

import { db } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import type { Key } from "@/i18n";
import { reconcileOne } from "./service";

export type CheckResult = { ok: true; changed: boolean } | { ok: false; error: Key };

/** "Check status": ask Selcom what happened to one payment. Never sends money; it only asks by the same transaction id. */
export async function checkPayoutStatus(id: unknown): Promise<CheckResult> {
  const session = await requireSection("approvals");
  if (typeof id !== "string" || !id) return { ok: false, error: "payments.err.notFound" };
  try {
    const own = await db.paymentRequest.findFirst({ where: { id, delivery: { is: { organizationId: session.organizationId } }, bankClient: { kind: "AGGREGATOR" } }, select: { id: true } });
    if (!own) return { ok: false, error: "payments.err.notFound" };
    return { ok: true, changed: (await reconcileOne(id)) === "changed" };
  } catch (e) {
    console.error("Check payout status failed:", e);
    return { ok: false, error: "payments.err.server" };
  }
}
