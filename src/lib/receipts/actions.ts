"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import { farmerScope } from "@/lib/farmers/queries";
import { formatNumber, nextSequence } from "@/lib/sequence";
import { isLocale, type Key } from "@/i18n";
import { generateCode, receiptAllowed, seal, type ReceiptData, type ReceiptKind } from "./core";

export type IssueResult = { ok: true; id: string } | { ok: false; error: Key };

const isKind = (k: unknown): k is ReceiptKind => k === "DELIVERY" || k === "PAYMENT";

type D = {
  id: string;
  number: string;
  status: string;
  litres: unknown;
  grade: string | null;
  pricePerLitre: unknown;
  totalAmount: unknown;
  createdAt: Date;
  measurements: unknown;
  organization: { name: string };
  center: { name: string };
  farmer: { fullName: string; code: string; locale: string };
  gradingProfile: { rules: unknown } | null;
  paymentRequest: { bankReference: string | null; paidAt: Date | null } | null;
};

function freeze(d: D, kind: ReceiptKind, number: string, now: Date): ReceiptData | null {
  const m = (d.measurements ?? {}) as { readings?: Record<string, number | string>; assessment?: { key: string; value: number | string; grade: string }[] };
  const params = ((d.gradingProfile?.rules as { parameters?: { key: string; unit?: string }[] } | null)?.parameters ?? []) as { key: string; unit?: string }[];
  if (kind === "PAYMENT" && (!d.paymentRequest?.bankReference || !d.paymentRequest.paidAt)) return null;
  return {
    v: 1,
    kind,
    number,
    issuedAt: now.toISOString(),
    organization: d.organization.name,
    center: d.center.name,
    farmer: { name: d.farmer.fullName, code: d.farmer.code },
    delivery: {
      number: d.number,
      receivedAt: d.createdAt.toISOString(),
      litres: Number(d.litres),
      grade: d.grade,
      readings: (m.assessment ?? []).map((a) => ({ key: a.key, value: a.value, unit: params.find((p) => p.key === a.key)?.unit ?? null, grade: a.grade })),
      pricePerLitre: d.pricePerLitre === null ? null : Number(d.pricePerLitre),
      total: d.totalAmount === null ? null : Number(d.totalAmount),
    },
    payment: kind === "PAYMENT" && d.paymentRequest?.bankReference && d.paymentRequest.paidAt ? { reference: d.paymentRequest.bankReference, paidAt: d.paymentRequest.paidAt.toISOString() } : null,
  };
}

/** Issue a receipt for a delivery (or open the one already issued). The facts are frozen and sealed when it is issued. */
export async function issueReceipt(deliveryId: unknown, kind: unknown): Promise<IssueResult> {
  const session = await requireSection("deliveries");
  if (typeof deliveryId !== "string" || !deliveryId || !isKind(kind)) return { ok: false, error: "receipt.err.notFound" };
  const existing = async () => {
    const r = (await db.receipt.findFirst({ where: { deliveryId, kind, organizationId: session.organizationId }, select: { id: true } })) as { id: string } | null;
    return r?.id ?? null;
  };
  try {
    const have = await existing();
    if (have) return { ok: true, id: have };
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const id = await db.$transaction(async (tx: Tx): Promise<string | Key> => {
          const d = (await tx.delivery.findFirst({
            where: { id: deliveryId, ...farmerScope(session) },
            include: { organization: { select: { name: true } }, center: { select: { name: true } }, farmer: { select: { fullName: true, code: true, locale: true } }, gradingProfile: { select: { rules: true } }, paymentRequest: { select: { bankReference: true, paidAt: true } } },
          })) as D | null;
          if (!d) return "receipt.err.notFound";
          if (!receiptAllowed(kind, d.status)) return kind === "PAYMENT" ? "receipt.err.notPaid" : "receipt.err.notReady";
          const n = await nextSequence(tx, session.organizationId, "receipt");
          const number = formatNumber("RC", n);
          const now = new Date();
          const data = freeze(d, kind, number, now);
          if (!data) return "receipt.err.notPaid";
          const code = generateCode();
          const r = (await tx.receipt.create({
            data: { organizationId: session.organizationId, deliveryId, kind, number, code, locale: isLocale(d.farmer.locale) ? d.farmer.locale : "sw", data: JSON.parse(JSON.stringify(data)), checksum: seal(data, code), issuedById: session.userId, issuedAt: now },
            select: { id: true },
          })) as { id: string };
          await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "RECEIPT_ISSUE", entity: "Receipt", entityId: r.id, label: `${number} (${d.number})`, changes: null });
          return r.id;
        });
        if (id.includes(".")) return { ok: false, error: id as Key };
        revalidatePath(`/deliveries/${deliveryId}`);
        return { ok: true, id };
      } catch (e) {
        // Two people pressing "issue" at once: the loser finds the winner's receipt. A clashing code/number just retries.
        if ((e as { code?: string }).code !== "P2002") throw e;
        const won = await existing();
        if (won) return { ok: true, id: won };
      }
    }
    return { ok: false, error: "receipt.err.server" };
  } catch (e) {
    console.error("Issue receipt failed:", e);
    return { ok: false, error: "receipt.err.server" };
  }
}

/** Count a print or reprint, and log it. */
export async function recordReceiptPrint(receiptId: unknown): Promise<void> {
  const session = await requireSection("deliveries");
  if (typeof receiptId !== "string" || !receiptId) return;
  try {
    await db.$transaction(async (tx: Tx) => {
      const r = (await tx.receipt.findFirst({ where: { id: receiptId, organizationId: session.organizationId }, select: { id: true, number: true, printCount: true } })) as { id: string; number: string; printCount: number } | null;
      if (!r) return;
      await tx.receipt.updateMany({ where: { id: r.id, organizationId: session.organizationId }, data: { printCount: { increment: 1 } } });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "RECEIPT_PRINT", entity: "Receipt", entityId: r.id, label: r.number, changes: { printCount: { old: r.printCount, new: r.printCount + 1 } } });
    });
  } catch (e) {
    console.error("Could not count the print:", e);
  }
}
