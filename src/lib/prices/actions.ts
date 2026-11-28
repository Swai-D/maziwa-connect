"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import { validatePrices } from "@/lib/pricing";
import type { Key } from "@/i18n";

export type SavePricesResult = { ok: true } | { ok: false; error: Key };

/** Replace the price list. A new list is created and the old one is switched off, so earlier
 *  deliveries (which store their own price) and the history stay exactly as they were. */
export async function savePrices(input: unknown): Promise<SavePricesResult> {
  const session = await requireSection("prices");
  const i = (input ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => Number(String(v ?? "").trim().replace(",", "."));
  const p = { GRADE_1: num(i.GRADE_1), GRADE_2: num(i.GRADE_2), GRADE_3: num(i.GRADE_3) };
  const check = validatePrices(p);
  if (check !== "ok") return { ok: false, error: check === "order" ? "prices.err.order" : "prices.err.invalid" };

  try {
    await db.$transaction(async (tx: Tx) => {
      await tx.priceList.updateMany({ where: { organizationId: session.organizationId, active: true }, data: { active: false } });
      const list = await tx.priceList.create({
        data: {
          organizationId: session.organizationId,
          name: `Prices ${new Date().toISOString().slice(0, 10)}`,
          active: true,
          items: { create: (Object.keys(p) as (keyof typeof p)[]).map((grade) => ({ grade, pricePerLitre: p[grade] })) },
        },
        select: { id: true },
      });
      await recordAudit(tx, {
        organizationId: session.organizationId,
        actorId: session.userId,
        action: "UPDATE",
        entity: "PriceList",
        entityId: list.id,
        label: "Prices",
        changes: Object.fromEntries((Object.keys(p) as (keyof typeof p)[]).map((g) => [g, { old: null, new: p[g] }])),
      });
    });
    revalidatePath("/prices");
    return { ok: true };
  } catch (e) {
    console.error("Saving prices failed:", e);
    return { ok: false, error: "prices.err.server" };
  }
}
