"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { hashPassword } from "@/lib/auth/password";
import { diffFields, recordAudit, type Changes } from "@/lib/audit";
import { DEFAULT_PRICES, DEFAULT_PROFILE_NAME, DEFAULT_RULES } from "@/lib/grading/default-rules";
import type { Key } from "@/i18n";
import { listPrice, renewalPeriod, validatePlan, validateRenewal, type PlanInput, type RenewalInput } from "./billing";
import { parseLimit } from "./limits";
import { PLAN_CODE, deleteConfirmed, tempPassword, validateNewShop, validateShopEdit } from "./rules";

export type PlatformResult = { ok: true; password?: string; shopId?: string } | { ok: false; error: Key };

/** Only platform administrators. Re-checked on every action: the page is not the gate. */
async function platform() {
  const s = await requireSection("platform");
  return s.role === "PLATFORM_ADMIN" ? s : null;
}

type Shop = { id: string; name: string; status: "ACTIVE" | "TRIAL" | "SUSPENDED"; plan: string; paidUntil: Date | null; trialEndsAt: Date | null; deletedAt: Date | null };

/** A plan the platform currently offers. */
async function offered(code: unknown): Promise<boolean> {
  if (typeof code !== "string" || !PLAN_CODE.test(code)) return false;
  return !!(await db.subscriptionPlan.findFirst({ where: { code, active: true }, select: { id: true } }));
}

async function shop(id: unknown): Promise<Shop | null> {
  if (typeof id !== "string" || !id) return null;
  return (await db.organization.findFirst({ where: { id, isPlatform: false }, select: { id: true, name: true, status: true, plan: true, paidUntil: true, trialEndsAt: true, deletedAt: true } })) as Shop | null;
}

/** Record a platform action in the platform's own log AND in the shop's log, so the shop can see what the platform did. */
async function audit(tx: Tx, actor: { userId: string; organizationId: string }, shopId: string, shopName: string, action: string, changes: Changes | null) {
  await recordAudit(tx, { organizationId: actor.organizationId, actorId: actor.userId, action, entity: "Organization", entityId: shopId, label: shopName, changes });
  await recordAudit(tx, { organizationId: shopId, actorId: actor.userId, action, entity: "Organization", entityId: shopId, label: shopName, changes });
}

/** Open a new shop in one go: organisation, first center, owner account, grading rules and prices. All or nothing. */
export async function createShop(raw: Record<string, unknown>): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  const v = validateNewShop(raw ?? {});
  if (!v.ok) return v;
  const s = v.value;
  const password = tempPassword();
  try {
    if (!(await offered(s.plan))) return { ok: false, error: "platform.err.plan" };
    const passwordHash = await hashPassword(password);
    const now = Date.now();
    const id = await db.$transaction(async (tx: Tx) => {
      const org = (await tx.organization.create({
        data: { name: s.name, status: "TRIAL", plan: s.plan, trialEndsAt: s.trialDays ? new Date(now + s.trialDays * 86_400_000) : null },
        select: { id: true },
      })) as { id: string };
      await tx.center.create({ data: { organizationId: org.id, name: s.centerName, region: s.region } });
      const owner = (await tx.user.create({ data: { organizationId: org.id, name: s.ownerName, email: s.ownerEmail, role: "ADMIN", passwordHash, mustChangePassword: true }, select: { id: true } })) as { id: string };
      await tx.gradingProfile.create({ data: { organizationId: org.id, name: DEFAULT_PROFILE_NAME, version: 1, active: true, rules: JSON.parse(JSON.stringify(DEFAULT_RULES)) } });
      await tx.priceList.create({
        data: {
          organizationId: org.id,
          name: "Starting prices",
          active: true,
          items: { create: Object.entries(DEFAULT_PRICES).map(([grade, pricePerLitre]) => ({ grade: grade as "GRADE_1" | "GRADE_2" | "GRADE_3", pricePerLitre })) },
        },
      });
      await recordAudit(tx, { organizationId: org.id, actorId: session.userId, action: "USER_CREATE", entity: "User", entityId: owner.id, label: s.ownerEmail, changes: { role: { old: null, new: "ADMIN" } } });
      await audit(tx, session, org.id, s.name, "PLATFORM_SHOP_CREATE", { plan: { old: null, new: s.plan }, trialDays: { old: null, new: s.trialDays } });
      return org.id;
    });
    revalidatePath("/platform");
    return { ok: true, password, shopId: id };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { ok: false, error: "platform.err.exists" };
    console.error("Create shop failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

/** Switch a shop off or back on. Its data is untouched; people simply cannot sign in and the bank API refuses it. */
export async function setShopSuspended(id: unknown, suspended: unknown): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  try {
    const o = await shop(id);
    if (!o || o.deletedAt) return { ok: false, error: "platform.err.notFound" };
    const on = suspended === true;
    // Back on: a shop with a paid date returns as ACTIVE, one still on trial as TRIAL.
    const next = on ? "SUSPENDED" : o.trialEndsAt && !o.paidUntil ? "TRIAL" : "ACTIVE";
    await db.$transaction(async (tx: Tx) => {
      await tx.organization.updateMany({ where: { id: o.id, isPlatform: false }, data: { status: next } });
      await audit(tx, session, o.id, o.name, on ? "PLATFORM_SHOP_SUSPEND" : "PLATFORM_SHOP_RESUME", { status: { old: o.status, new: next } });
    });
    revalidatePath("/platform");
    return { ok: true };
  } catch (e) {
    console.error("Suspend shop failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

/** Record a subscription payment and move the paid-until date forward. The same idempotency key sent twice records one
 *  payment, so a double click or a retry cannot extend the subscription twice. */
export async function renewShop(id: unknown, raw: Record<string, unknown>): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  try {
    const o = await shop(id);
    if (!o || o.deletedAt) return { ok: false, error: "platform.err.notFound" };
    const plan = (await db.subscriptionPlan.findUnique({ where: { code: o.plan } })) as { code: string; name: string; monthlyPrice: number; annualPrice: number | null } | null;
    if (!plan) return { ok: false, error: "platform.err.noPlan" };
    const input = (raw ?? {}) as Record<string, unknown>;
    const price = listPrice(plan, Number(input.months));
    const v = validateRenewal(input as unknown as RenewalInput, price);
    if (!v.ok) return v;
    const p = v.value;
    const done = await db.$transaction(async (tx: Tx): Promise<boolean> => {
      const same = await tx.subscriptionPayment.findFirst({ where: { idempotencyKey: p.idempotencyKey, organizationId: o.id }, select: { id: true } });
      if (same) return true; // already recorded: change nothing
      const cur = (await tx.organization.findFirst({ where: { id: o.id, isPlatform: false }, select: { paidUntil: true, status: true } })) as { paidUntil: Date | null; status: "ACTIVE" | "TRIAL" | "SUSPENDED" } | null;
      if (!cur) return false;
      const period = renewalPeriod(cur.paidUntil, p.paidOn, p.months);
      // Only move the date if nobody else changed it meanwhile (two administrators renewing at once).
      const moved = await tx.organization.updateMany({ where: { id: o.id, isPlatform: false, paidUntil: cur.paidUntil }, data: { paidUntil: period.end, status: cur.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE" } });
      if (moved.count !== 1) return false;
      await tx.subscriptionPayment.create({
        data: { organizationId: o.id, recordedById: session.userId, idempotencyKey: p.idempotencyKey, planCode: plan.code, planName: plan.name, planPrice: price, discount: p.discount, discountReason: p.discountReason, amount: price - p.discount, method: p.method, reference: p.reference, note: p.note, months: p.months, paidOn: p.paidOn, periodStart: period.start, periodEnd: period.end },
      });
      await audit(tx, session, o.id, o.name, "PLATFORM_SHOP_RENEW", { paidUntil: { old: cur.paidUntil?.toISOString().slice(0, 10) ?? null, new: period.end.toISOString().slice(0, 10) }, amount: { old: null, new: price - p.discount } });
      return true;
    });
    if (!done) return { ok: false, error: "platform.err.retry" };
    revalidatePath("/platform");
    return { ok: true };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { ok: true }; // the same payment key arrived twice at the same moment
    console.error("Renew shop failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

/** Create a plan (no id) or change one (with id). */
export async function savePlan(id: unknown, raw: Record<string, unknown>): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  const v = validatePlan((raw ?? {}) as unknown as PlanInput);
  if (!v.ok) return v;
  try {
    await db.$transaction(async (tx: Tx) => {
      const rec = typeof id === "string" && id ? await tx.subscriptionPlan.update({ where: { id }, data: v.value, select: { id: true } }) : await tx.subscriptionPlan.create({ data: v.value, select: { id: true } });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: id ? "PLATFORM_PLAN_UPDATE" : "PLATFORM_PLAN_CREATE", entity: "SubscriptionPlan", entityId: (rec as { id: string }).id, label: v.value.code, changes: { monthlyPrice: { old: null, new: v.value.monthlyPrice } } });
    });
    revalidatePath("/platform/plans");
    return { ok: true };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { ok: false, error: "platform.err.planExists" };
    if ((e as { code?: string }).code === "P2025") return { ok: false, error: "platform.err.notFound" };
    console.error("Save plan failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

/** A plan that any shop is on, or that appears in a payment, cannot be deleted (switch it off instead). */
export async function deletePlan(id: unknown): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  if (typeof id !== "string" || !id) return { ok: false, error: "platform.err.notFound" };
  try {
    const plan = (await db.subscriptionPlan.findUnique({ where: { id }, select: { id: true, code: true } })) as { id: string; code: string } | null;
    if (!plan) return { ok: false, error: "platform.err.notFound" };
    const used = (await db.organization.count({ where: { plan: plan.code } })) + (await db.subscriptionPayment.count({ where: { planCode: plan.code } }));
    if (used > 0) return { ok: false, error: "platform.err.planInUse" };
    await db.$transaction(async (tx: Tx) => {
      await tx.subscriptionPlan.delete({ where: { id } });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "PLATFORM_PLAN_DELETE", entity: "SubscriptionPlan", entityId: id, label: plan.code, changes: null });
    });
    revalidatePath("/platform/plans");
    return { ok: true };
  } catch (e) {
    console.error("Delete plan failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

/** Change the shop's name and its first administrator's name and email. */
export async function updateShop(id: unknown, raw: Record<string, unknown>): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  const v = validateShopEdit(raw ?? {});
  if (!v.ok) return v;
  try {
    const o = await shop(id);
    if (!o || o.deletedAt) return { ok: false, error: "platform.err.notFound" };
    const owner = (await db.user.findFirst({ where: { organizationId: o.id, role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true } })) as { id: string; name: string; email: string } | null;
    if (!owner) return { ok: false, error: "platform.err.noOwner" };
    await db.$transaction(async (tx: Tx) => {
      await tx.organization.updateMany({ where: { id: o.id, isPlatform: false }, data: { name: v.value.name } });
      await tx.user.updateMany({ where: { id: owner.id, organizationId: o.id }, data: { name: v.value.ownerName, email: v.value.ownerEmail } });
      await audit(tx, session, o.id, v.value.name, "PLATFORM_SHOP_UPDATE", diffFields({ name: o.name, ownerName: owner.name, ownerEmail: owner.email } as Record<string, unknown>, { name: v.value.name, ownerName: v.value.ownerName, ownerEmail: v.value.ownerEmail } as Record<string, unknown>, ["name", "ownerName", "ownerEmail"]));
    });
    revalidatePath("/platform");
    return { ok: true };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { ok: false, error: "platform.err.exists" };
    console.error("Update shop failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

/** Mark a "we have paid" message as dealt with. Renewing is a separate step. */
export async function handleNotice(id: unknown): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  if (typeof id !== "string" || !id) return { ok: false, error: "platform.err.notFound" };
  try {
    await db.paymentNotice.updateMany({ where: { id, status: "PENDING" }, data: { status: "HANDLED", handledById: session.userId, handledAt: new Date() } });
    revalidatePath("/platform/notices");
    return { ok: true };
  } catch (e) {
    console.error("Handle notice failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

export async function changePlan(id: unknown, plan: unknown): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  try {
    if (!(await offered(plan))) return { ok: false, error: "platform.err.plan" };
    const o = await shop(id);
    if (!o || o.deletedAt) return { ok: false, error: "platform.err.notFound" };
    const code = plan as string; // checked by offered() above
    if (o.plan === code) return { ok: true };
    await db.$transaction(async (tx: Tx) => {
      await tx.organization.updateMany({ where: { id: o.id, isPlatform: false }, data: { plan: code } });
      await audit(tx, session, o.id, o.name, "PLATFORM_SHOP_PLAN", { plan: { old: o.plan, new: code } });
    });
    revalidatePath("/platform");
    return { ok: true };
  } catch (e) {
    console.error("Change plan failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

/** Close a shop (soft delete): nobody can sign in, but every record and the audit trail stay. Needs the exact name typed. */
export async function deleteShop(id: unknown, typedName: unknown): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  try {
    const o = await shop(id);
    if (!o || o.deletedAt) return { ok: false, error: "platform.err.notFound" };
    if (!deleteConfirmed(typedName, o.name)) return { ok: false, error: "platform.err.confirm" };
    await db.$transaction(async (tx: Tx) => {
      await tx.organization.updateMany({ where: { id: o.id, isPlatform: false }, data: { deletedAt: new Date(), status: "SUSPENDED" } });
      await audit(tx, session, o.id, o.name, "PLATFORM_SHOP_DELETE", { deleted: { old: false, new: true } });
    });
    revalidatePath("/platform");
    return { ok: true };
  } catch (e) {
    console.error("Delete shop failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

/** Give the shop's first administrator a new temporary password (shown once), e.g. when they are locked out. */
export async function resetOwnerPassword(id: unknown): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  try {
    const o = await shop(id);
    if (!o || o.deletedAt) return { ok: false, error: "platform.err.notFound" };
    const owner = (await db.user.findFirst({ where: { organizationId: o.id, role: "ADMIN", active: true }, orderBy: { createdAt: "asc" }, select: { id: true, email: true } })) as { id: string; email: string } | null;
    if (!owner) return { ok: false, error: "platform.err.noOwner" };
    const password = tempPassword();
    const passwordHash = await hashPassword(password);
    await db.$transaction(async (tx: Tx) => {
      await tx.user.updateMany({ where: { id: owner.id, organizationId: o.id }, data: { passwordHash, mustChangePassword: true, passwordChangedAt: new Date(), sessionVersion: { increment: 1 } } });
      await audit(tx, session, o.id, o.name, "PLATFORM_OWNER_PASSWORD_RESET", null); // the password itself is never logged
    });
    return { ok: true, password };
  } catch (e) {
    console.error("Reset owner password failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

/** A special deal for one shop: its own user and farmer limits, replacing the plan's. Empty means follow the plan. */
export async function saveLimits(id: unknown, raw: Record<string, unknown>): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  const users = parseLimit(raw?.limitUsers, 100_000);
  const farmers = parseLimit(raw?.limitFarmers);
  if (users === "bad" || farmers === "bad") return { ok: false, error: "platform.err.limit" };
  try {
    const o = (await db.organization.findFirst({ where: { id: typeof id === "string" ? id : "", isPlatform: false, deletedAt: null }, select: { id: true, name: true, limitUsers: true, limitFarmers: true } })) as { id: string; name: string; limitUsers: number | null; limitFarmers: number | null } | null;
    if (!o) return { ok: false, error: "platform.err.notFound" };
    await db.$transaction(async (tx: Tx) => {
      await tx.organization.updateMany({ where: { id: o.id, isPlatform: false }, data: { limitUsers: users, limitFarmers: farmers } });
      await audit(tx, session, o.id, o.name, "PLATFORM_SHOP_LIMITS", diffFields({ limitUsers: o.limitUsers, limitFarmers: o.limitFarmers } as Record<string, unknown>, { limitUsers: users, limitFarmers: farmers } as Record<string, unknown>, ["limitUsers", "limitFarmers"]));
    });
    revalidatePath("/platform");
    return { ok: true };
  } catch (e) {
    console.error("Save limits failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}
