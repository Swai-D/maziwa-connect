"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { hashPassword } from "@/lib/auth/password";
import { recordAudit, diffFields } from "@/lib/audit";
import type { Key } from "@/i18n";
import { roomFor } from "@/lib/platform/limit-check";
import { guardChange, validatePassword, validateUser } from "./rules";

export type UserResult = { ok: true } | { ok: false; error: Key };
type Raw = { name: unknown; email?: unknown; role: unknown; centerId: unknown; locale: unknown };

async function admin() {
  const s = await requireSection("settings");
  return s.role === "ADMIN" ? s : null;
}

async function centerOk(organizationId: string, centerId: string | null) {
  if (!centerId) return true;
  return !!(await db.center.findFirst({ where: { id: centerId, organizationId }, select: { id: true } }));
}

/** Add a user with a temporary password the administrator hands over. Administrators only. */
export async function createUser(raw: Raw, password: unknown): Promise<UserResult> {
  const session = await admin();
  if (!session) return { ok: false, error: "settings.err.role" };
  const v = validateUser(raw, true);
  if (!v.ok) return v;
  const pe = validatePassword(password);
  if (pe) return { ok: false, error: pe };
  try {
    if (!(await centerOk(session.organizationId, v.value.centerId))) return { ok: false, error: "settings.users.err.center" };
    const full = await roomFor(db, session.organizationId, "users");
    if (full) return { ok: false, error: full };
    if (await db.user.findUnique({ where: { email: v.value.email! }, select: { id: true } })) return { ok: false, error: "settings.users.err.exists" };
    const passwordHash = await hashPassword(password as string);
    await db.$transaction(async (tx: Tx) => {
      const u = (await tx.user.create({ data: { organizationId: session.organizationId, name: v.value.name, email: v.value.email!, role: v.value.role, centerId: v.value.centerId, locale: v.value.locale, passwordHash, mustChangePassword: true }, select: { id: true } })) as { id: string };
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "USER_CREATE", entity: "User", entityId: u.id, label: v.value.email, changes: { role: { old: null, new: v.value.role } } });
    });
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { ok: false, error: "settings.users.err.exists" };
    console.error("Create user failed:", e);
    return { ok: false, error: "settings.err.server" };
  }
}

export async function updateUser(id: unknown, raw: Raw, active: unknown): Promise<UserResult> {
  const session = await admin();
  if (!session) return { ok: false, error: "settings.err.role" };
  if (typeof id !== "string" || !id) return { ok: false, error: "settings.users.err.notFound" };
  const v = validateUser(raw, false);
  if (!v.ok) return v;
  const newActive = active === true;
  try {
    if (!(await centerOk(session.organizationId, v.value.centerId))) return { ok: false, error: "settings.users.err.center" };
    const out = await db.$transaction(async (tx: Tx): Promise<Key | null> => {
      const u = (await tx.user.findFirst({ where: { id, organizationId: session.organizationId }, select: { id: true, email: true, name: true, role: true, active: true, centerId: true, locale: true } })) as { id: string; email: string; name: string; role: "ADMIN" | "CENTER_MANAGER" | "OPERATOR" | "BANK_OFFICER"; active: boolean; centerId: string | null; locale: string | null } | null;
      if (!u) return "settings.users.err.notFound";
      if (newActive && !u.active) {
        const full = await roomFor(tx, session.organizationId, "users"); // switching a person back on counts as adding one
        if (full) return full;
      }
      const activeAdmins = await tx.user.count({ where: { organizationId: session.organizationId, role: "ADMIN", active: true } });
      const blocked = guardChange({ actorId: session.userId, targetId: u.id, targetRole: u.role, targetActive: u.active, newRole: v.value.role, newActive, activeAdmins });
      if (blocked) return blocked;
      const next = { name: v.value.name, role: v.value.role, centerId: v.value.centerId, locale: v.value.locale, active: newActive };
      // A changed role or a stopped account ends the person's older sessions straight away.
      const ends = u.role !== v.value.role || u.active !== newActive;
      await tx.user.updateMany({ where: { id, organizationId: session.organizationId }, data: ends ? { ...next, sessionVersion: { increment: 1 } } : next });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "USER_UPDATE", entity: "User", entityId: id, label: u.email, changes: diffFields({ name: u.name, role: u.role, centerId: u.centerId, locale: u.locale, active: u.active } as Record<string, unknown>, next as Record<string, unknown>, ["name", "role", "centerId", "locale", "active"]) });
      return null;
    });
    if (out) return { ok: false, error: out };
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    console.error("Update user failed:", e);
    return { ok: false, error: "settings.err.server" };
  }
}

export async function resetUserPassword(id: unknown, password: unknown): Promise<UserResult> {
  const session = await admin();
  if (!session) return { ok: false, error: "settings.err.role" };
  if (typeof id !== "string" || !id) return { ok: false, error: "settings.users.err.notFound" };
  const pe = validatePassword(password);
  if (pe) return { ok: false, error: pe };
  try {
    const passwordHash = await hashPassword(password as string);
    const ok = await db.$transaction(async (tx: Tx) => {
      const r = await tx.user.updateMany({ where: { id, organizationId: session.organizationId }, data: { passwordHash, mustChangePassword: true, passwordChangedAt: new Date(), sessionVersion: { increment: 1 } } });
      if (r.count !== 1) return false;
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "USER_PASSWORD_RESET", entity: "User", entityId: id, changes: null });
      return true;
    });
    if (!ok) return { ok: false, error: "settings.users.err.notFound" };
    return { ok: true };
  } catch (e) {
    console.error("Reset password failed:", e);
    return { ok: false, error: "settings.err.server" };
  }
}

/** An admin switches off another person's two-step verification (a lost phone with no recovery codes). They set it up again at their next sign-in. Never your own: that would be a way around the code. */
export async function resetUserMfa(id: unknown): Promise<UserResult> {
  const session = await admin();
  if (!session) return { ok: false, error: "settings.err.role" };
  if (typeof id !== "string" || !id) return { ok: false, error: "settings.users.err.notFound" };
  if (id === session.userId) return { ok: false, error: "mfa.err.self" };
  try {
    const ok = await db.$transaction(async (tx: Tx) => {
      const r = await tx.user.updateMany({ where: { id, organizationId: session.organizationId }, data: { totpSecretEnc: null, totpEnabledAt: null, totpLastStep: null, sessionVersion: { increment: 1 } } });
      if (r.count !== 1) return false;
      await tx.recoveryCode.deleteMany({ where: { userId: id } });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "MFA_RESET", entity: "User", entityId: id, changes: null });
      return true;
    });
    return ok ? { ok: true } : { ok: false, error: "settings.users.err.notFound" };
  } catch (e) {
    console.error("Reset two-step verification failed:", e);
    return { ok: false, error: "settings.err.server" };
  }
}
