"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { hashPassword } from "@/lib/auth/password";
import { recordAudit, type Changes } from "@/lib/audit";
import { DEFAULT_PRICES, DEFAULT_PROFILE_NAME, DEFAULT_RULES } from "@/lib/grading/default-rules";
import type { Key } from "@/i18n";
import { isPlan } from "./plans";
import { deleteConfirmed, renewedUntil, tempPassword, validateNewShop, validateRenewDays } from "./rules";

export type PlatformResult = { ok: true; password?: string; shopId?: string } | { ok: false; error: Key };

/** Only platform administrators. Re-checked on every action: the page is not the gate. */
async function platform() {
  const s = await requireSection("platform");
  return s.role === "PLATFORM_ADMIN" ? s : null;
}

type Shop = { id: string; name: string; status: "ACTIVE" | "TRIAL" | "SUSPENDED"; plan: string; paidUntil: Date | null; trialEndsAt: Date | null; deletedAt: Date | null };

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
    const passwordHash = await hashPassword(password);
    const now = Date.now();
    const id = await db.$transaction(async (tx: Tx) => {
      const org = (await tx.organization.create({
        data: { name: s.name, status: "TRIAL", plan: s.plan, trialEndsAt: s.trialDays ? new Date(now + s.trialDays * 86_400_000) : null },
        select: { id: true },
      })) as { id: string };
      await tx.center.create({ data: { organizationId: org.id, name: s.centerName, region: s.region } });
      const owner = (await tx.user.create({ data: { organizationId: org.id, name: s.ownerName, email: s.ownerEmail, role: "ADMIN", passwordHash }, select: { id: true } })) as { id: string };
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

/** Add paid days. A trial becomes a paid, active shop. */
export async function renewShop(id: unknown, days: unknown): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  const n = validateRenewDays(days);
  if (n === null) return { ok: false, error: "platform.err.days" };
  try {
    const o = await shop(id);
    if (!o || o.deletedAt) return { ok: false, error: "platform.err.notFound" };
    const until = renewedUntil(o.paidUntil, n);
    await db.$transaction(async (tx: Tx) => {
      await tx.organization.updateMany({ where: { id: o.id, isPlatform: false }, data: { paidUntil: until, status: o.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE" } });
      await audit(tx, session, o.id, o.name, "PLATFORM_SHOP_RENEW", { paidUntil: { old: o.paidUntil?.toISOString() ?? null, new: until.toISOString() } });
    });
    revalidatePath("/platform");
    return { ok: true };
  } catch (e) {
    console.error("Renew shop failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}

export async function changePlan(id: unknown, plan: unknown): Promise<PlatformResult> {
  const session = await platform();
  if (!session) return { ok: false, error: "platform.err.role" };
  if (!isPlan(plan)) return { ok: false, error: "platform.err.plan" };
  try {
    const o = await shop(id);
    if (!o || o.deletedAt) return { ok: false, error: "platform.err.notFound" };
    if (o.plan === plan) return { ok: true };
    await db.$transaction(async (tx: Tx) => {
      await tx.organization.updateMany({ where: { id: o.id, isPlatform: false }, data: { plan } });
      await audit(tx, session, o.id, o.name, "PLATFORM_SHOP_PLAN", { plan: { old: o.plan, new: plan } });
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
      await tx.user.updateMany({ where: { id: owner.id, organizationId: o.id }, data: { passwordHash } });
      await audit(tx, session, o.id, o.name, "PLATFORM_OWNER_PASSWORD_RESET", null); // the password itself is never logged
    });
    return { ok: true, password };
  } catch (e) {
    console.error("Reset owner password failed:", e);
    return { ok: false, error: "platform.err.server" };
  }
}
