import type { Tx } from "@/lib/db";

/** Next number for a counter ("farmer", "delivery", "receipt", ...), per organisation.
 *  The increment happens in one database statement, so two people saving at the same moment never
 *  get the same number. Call it inside the same transaction that saves the record, so a failed save
 *  does not burn a number. */
export async function nextSequence(tx: Tx, organizationId: string, key: string): Promise<number> {
  for (let attempt = 0; ; attempt++) {
    try {
      const row = await tx.documentSequence.upsert({
        where: { organizationId_key: { organizationId, key } },
        create: { organizationId, key, lastValue: 1 },
        update: { lastValue: { increment: 1 } },
        select: { lastValue: true },
      });
      return row.lastValue;
    } catch (e) {
      // Two first-ever calls can race to create the row; the loser just tries again.
      if (attempt === 0 && (e as { code?: string }).code === "P2002") continue;
      throw e;
    }
  }
}

/** formatNumber("FM", 42) -> "FM-000042" */
export function formatNumber(prefix: string, n: number, width = 6): string {
  return `${prefix}-${String(n).padStart(width, "0")}`;
}
