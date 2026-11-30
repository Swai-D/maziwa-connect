import { db } from "@/lib/db";
import type { Grade } from "@/lib/grading/engine";

export type PriceListPrices = Record<Grade, number | null>;

export type PriceListRow = {
  id: string;
  name: string;
  active: boolean;
  effectiveFrom: string;
  createdAt: string;
  prices: PriceListPrices;
};

/** Every price list for the organisation, newest first. The active list is shown first. */
export async function listPriceLists(organizationId: string): Promise<PriceListRow[] | null> {
  try {
    const rows = await db.priceList.findMany({
      where: { organizationId },
      orderBy: [{ active: "desc" }, { effectiveFrom: "desc" }, { createdAt: "desc" }],
      include: { items: { select: { grade: true, pricePerLitre: true } } },
    });
    return rows.map((row) => {
      const prices: PriceListPrices = { GRADE_1: null, GRADE_2: null, GRADE_3: null, GRADE_4: null };
      for (const item of row.items as { grade: Grade; pricePerLitre: unknown }[]) {
        if (item.grade in prices) prices[item.grade] = Number(item.pricePerLitre);
      }
      return {
        id: row.id,
        name: row.name,
        active: row.active,
        effectiveFrom: row.effectiveFrom.toISOString(),
        createdAt: row.createdAt.toISOString(),
        prices,
      };
    });
  } catch (e) {
    console.error("Could not load price lists:", e);
    return null;
  }
}
