"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { canManagePrices } from "@/lib/auth/permissions";
import { recordAudit, type Changes } from "@/lib/audit";
import { validatePrices } from "@/lib/pricing";
import { DEFAULT_PRICES } from "@/lib/grading/default-rules";
import type { Key } from "@/i18n";

export type SavePricesResult = { ok: true } | { ok: false; error: Key };
export type PriceListResult = { ok: true; id: string } | { ok: false; error: Key };
export type PriceAction = { ok: true } | { ok: false; error: Key };

const E = {
  name: "prices.err.name",
  date: "prices.err.date",
  invalid: "prices.err.invalid",
  order: "prices.err.order",
  notFound: "prices.err.notFound",
  activeDelete: "prices.err.activeDelete",
  forbidden: "prices.err.forbidden",
  server: "prices.err.server",
} as const satisfies Record<string, Key>;

const PRICE_GRADES = ["GRADE_1", "GRADE_2", "GRADE_3"] as const;
type PriceGrade = (typeof PRICE_GRADES)[number];
type PriceValues = Record<PriceGrade, number>;

/** The name given to a list created by "restore defaults". */
const DEFAULT_PRICE_LIST_NAME = "Default prices";

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** "" / missing means "now"; a bad value is reported as invalid. */
function readDate(v: unknown): Date | "invalid" | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") return "invalid";
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00.000Z` : v);
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}

function readPrices(raw: unknown): PriceValues {
  const i = (raw ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => Number(String(v ?? "").trim().replace(",", "."));
  return { GRADE_1: num(i.GRADE_1), GRADE_2: num(i.GRADE_2), GRADE_3: num(i.GRADE_3) };
}

function priceChanges(before: Record<string, number | null>, after: PriceValues): Changes {
  return Object.fromEntries(PRICE_GRADES.map((g) => [g, { old: before[g] ?? null, new: after[g] }]));
}

function itemsOf(items: { grade: string; pricePerLitre: unknown }[]): Record<string, number | null> {
  const out: Record<string, number | null> = { GRADE_1: null, GRADE_2: null, GRADE_3: null, GRADE_4: null };
  for (const item of items) out[item.grade] = Number(item.pricePerLitre);
  return out;
}

function samePrices(before: Record<string, number | null>, after: PriceValues): boolean {
  return PRICE_GRADES.every((grade) => before[grade] === after[grade]);
}

function createItems(p: PriceValues) {
  return PRICE_GRADES.map((grade) => ({ grade, pricePerLitre: p[grade] }));
}

/** Replace the price list. Kept for older callers: a new list is created and the old one is
 *  switched off, so earlier deliveries (which store their own price) and the history stay exactly
 *  as they were. New screens use savePriceList so a list can also be edited in place. */
export async function savePrices(input: unknown): Promise<SavePricesResult> {
  const session = await requireSection("prices");
  if (!canManagePrices(session.role)) return { ok: false, error: E.forbidden };
  const p = readPrices(input);
  const check = validatePrices(p);
  if (check !== "ok") return { ok: false, error: check === "order" ? E.order : E.invalid };

  try {
    await db.$transaction(async (tx: Tx) => {
      await tx.priceList.updateMany({ where: { organizationId: session.organizationId, active: true }, data: { active: false } });
      const list = await tx.priceList.create({
        data: {
          organizationId: session.organizationId,
          name: `Prices ${new Date().toISOString().slice(0, 10)}`,
          active: true,
          items: { create: createItems(p) },
        },
        select: { id: true },
      });
      await recordAudit(tx, {
        organizationId: session.organizationId,
        actorId: session.userId,
        action: "CREATE",
        entity: "PriceList",
        entityId: list.id,
        label: "Prices",
        changes: priceChanges({}, p),
      });
    });
    revalidatePath("/prices");
    revalidatePath("/new-delivery");
    return { ok: true };
  } catch (e) {
    console.error("Saving prices failed:", e);
    return { ok: false, error: E.server };
  }
}

/** Create a new active price list using the built-in defaults; preserve previous lists. */
export async function restoreDefaultPrices(): Promise<PriceAction> {
  const session = await requireSection("prices");
  if (!canManagePrices(session.role)) return { ok: false, error: E.forbidden };

  try {
    await db.$transaction(async (tx: Tx) => {
      const current = await tx.priceList.findFirst({
        where: { organizationId: session.organizationId, active: true },
        include: { items: true },
      });
      await tx.priceList.updateMany({
        where: { organizationId: session.organizationId, active: true },
        data: { active: false },
      });
      const list = await tx.priceList.create({
        data: {
          organizationId: session.organizationId,
          name: DEFAULT_PRICE_LIST_NAME,
          active: true,
          items: { create: createItems(DEFAULT_PRICES) },
        },
        select: { id: true },
      });
      await recordAudit(tx, {
        organizationId: session.organizationId,
        actorId: session.userId,
        action: "RESTORE_DEFAULTS",
        entity: "PriceList",
        entityId: list.id,
        label: DEFAULT_PRICE_LIST_NAME,
        changes: priceChanges(current ? itemsOf(current.items) : {}, DEFAULT_PRICES),
      });
    });
    revalidatePath("/prices");
    revalidatePath("/new-delivery");
    revalidatePath("/approvals");
    return { ok: true };
  } catch (e) {
    console.error("Restoring default prices failed:", e);
    return { ok: false, error: E.server };
  }
}

/** Create a price list, or edit one (when `id` is given). Setting `active` puts it in force. */
export async function savePriceList(input: unknown): Promise<PriceListResult> {
  const session = await requireSection("prices");
  if (!canManagePrices(session.role)) return { ok: false, error: E.forbidden };

  const i = (input ?? {}) as { id?: unknown; name?: unknown; effectiveFrom?: unknown; active?: unknown; prices?: unknown };
  const name = text(i.name, 80);
  if (name.length < 2) return { ok: false, error: E.name };
  const date = readDate(i.effectiveFrom);
  if (date === "invalid") return { ok: false, error: E.date };
  const effectiveFrom = date ?? new Date();
  const p = readPrices(i.prices);
  const check = validatePrices(p);
  if (check !== "ok") return { ok: false, error: check === "order" ? E.order : E.invalid };
  const id = typeof i.id === "string" && i.id ? i.id : null;

  try {
    const result = await db.$transaction(async (tx: Tx) => {
      if (id) {
        const before = await tx.priceList.findFirst({
          where: { id, organizationId: session.organizationId },
          include: { items: true },
        });
        if (!before) return { ok: false as const, error: E.notFound };

        // A list that is already in force stays in force: to replace it, put another list in force.
        const active = before.active || i.active === true;
        if (active) {
          await tx.priceList.updateMany({
            where: { organizationId: session.organizationId, active: true, NOT: { id } },
            data: { active: false },
          });
        }
        // update (not updateMany): updateMany cannot replace the nested price items. Prisma allows the extra organisation filter on a unique where.
        await tx.priceList.update({
          where: { id, organizationId: session.organizationId },
          data: {
            name,
            effectiveFrom,
            active,
            items: { deleteMany: {}, create: createItems(p) },
          },
        });
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actorId: session.userId,
          action: "UPDATE",
          entity: "PriceList",
          entityId: id,
          label: name,
          changes: {
            name: { old: before.name, new: name },
            effectiveFrom: { old: before.effectiveFrom, new: effectiveFrom },
            active: { old: before.active, new: active },
            ...priceChanges(itemsOf(before.items), p),
          },
        });
        return { ok: true as const, id };
      }

      const activeCount = await tx.priceList.count({ where: { organizationId: session.organizationId, active: true } });
      const active = i.active === true || activeCount === 0; // the first list is always in force
      if (active) {
        await tx.priceList.updateMany({ where: { organizationId: session.organizationId, active: true }, data: { active: false } });
      }
      const created = await tx.priceList.create({
        data: {
          organizationId: session.organizationId,
          name,
          effectiveFrom,
          active,
          items: { create: createItems(p) },
        },
        select: { id: true },
      });
      await recordAudit(tx, {
        organizationId: session.organizationId,
        actorId: session.userId,
        action: "CREATE",
        entity: "PriceList",
        entityId: created.id,
        label: name,
        changes: priceChanges({}, p),
      });
      return { ok: true as const, id: created.id };
    });

    if (!result.ok) return result;
    revalidatePath("/prices");
    revalidatePath("/new-delivery");
    revalidatePath("/approvals");
    return result;
  } catch (e) {
    console.error("Saving price list failed:", e);
    return { ok: false, error: E.server };
  }
}

export async function activatePriceList(id: unknown): Promise<PriceAction> {
  const session = await requireSection("prices");
  if (!canManagePrices(session.role)) return { ok: false, error: E.forbidden };
  if (typeof id !== "string" || !id) return { ok: false, error: E.notFound };
  try {
    const before = await db.priceList.findFirst({ where: { id, organizationId: session.organizationId }, select: { id: true, name: true, active: true } });
    if (!before) return { ok: false, error: E.notFound };
    if (!before.active) {
      await db.$transaction(async (tx: Tx) => {
        await tx.priceList.updateMany({ where: { organizationId: session.organizationId, active: true }, data: { active: false } });
        await tx.priceList.updateMany({ where: { id, organizationId: session.organizationId }, data: { active: true, effectiveFrom: new Date() } });
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actorId: session.userId,
          action: "ACTIVATE",
          entity: "PriceList",
          entityId: id,
          label: before.name,
          changes: { active: { old: false, new: true } },
        });
      });
      revalidatePath("/prices");
      revalidatePath("/new-delivery");
    }
    return { ok: true };
  } catch (e) {
    console.error("Activating price list failed:", e);
    return { ok: false, error: E.server };
  }
}

export async function deletePriceList(id: unknown): Promise<PriceAction> {
  const session = await requireSection("prices");
  if (!canManagePrices(session.role)) return { ok: false, error: E.forbidden };
  if (typeof id !== "string" || !id) return { ok: false, error: E.notFound };
  try {
    const before = await db.priceList.findFirst({
      where: { id, organizationId: session.organizationId },
      include: { items: true },
    });
    if (!before) return { ok: false, error: E.notFound };
    if (before.active) return { ok: false, error: E.activeDelete };

    const oldPrices = itemsOf(before.items);
    await db.$transaction(async (tx: Tx) => {
      await tx.priceList.deleteMany({ where: { id, organizationId: session.organizationId } });
      await recordAudit(tx, {
        organizationId: session.organizationId,
        actorId: session.userId,
        action: "DELETE",
        entity: "PriceList",
        entityId: id,
        label: before.name,
        changes: Object.fromEntries(PRICE_GRADES.map((g) => [g, { old: oldPrices[g] ?? null, new: null }])),
      });
    });
    revalidatePath("/prices");
    return { ok: true };
  } catch (e) {
    console.error("Deleting price list failed:", e);
    return { ok: false, error: E.server };
  }
}
