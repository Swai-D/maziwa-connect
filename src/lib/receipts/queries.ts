import { db } from "@/lib/db";
import type { Session } from "@/lib/auth/session";
import { farmerScope } from "@/lib/farmers/queries";
import type { ReceiptKind } from "./core";

export type ReceiptSummary = { id: string; kind: ReceiptKind; number: string; code: string; printCount: number };

export async function listReceiptsFor(session: Session, deliveryId: string): Promise<ReceiptSummary[]> {
  try {
    return (await db.receipt.findMany({
      where: { deliveryId, organizationId: session.organizationId, delivery: farmerScope(session) },
      orderBy: { issuedAt: "asc" },
      select: { id: true, kind: true, number: true, code: true, printCount: true },
    })) as ReceiptSummary[];
  } catch (e) {
    console.error("Receipt list failed:", e);
    return [];
  }
}
