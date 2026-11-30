"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { canManageGrading } from "@/lib/auth/permissions";
import { recordAudit } from "@/lib/audit";
import type { Key } from "@/i18n";
import { DEFAULT_PROFILE_NAME, DEFAULT_RULES } from "./default-rules";
import { rulesSchema } from "./engine";

export type GradingResult = { ok: true; id: string; version: number } | { ok: false; error: Key; detail?: string };
export type GradingAction = { ok: true } | { ok: false; error: Key };

const E = {
  name: "grading.err.name",
  date: "grading.err.date",
  rules: "grading.err.rules",
  notFound: "grading.err.notFound",
  activeDelete: "grading.err.activeDelete",
  inUse: "grading.err.inUse",
  forbidden: "grading.err.forbidden",
  duplicate: "grading.err.duplicate",
  server: "grading.err.server",
} as const satisfies Record<string, Key>;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const json = (value: unknown) => JSON.parse(JSON.stringify(value));

function readDate(v: unknown): Date | "invalid" | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") return "invalid";
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00.000Z` : v);
  return Number.isNaN(d.getTime()) ? "invalid" : d;
}

/** The next version of this profile name inside the organisation. */
async function nextVersion(tx: Tx, organizationId: string, name: string): Promise<number> {
  const max = await tx.gradingProfile.aggregate({ where: { organizationId, name }, _max: { version: true } });
  return (max._max.version ?? 0) + 1;
}

/** Create a grading profile, or change one. Editing the profile in force creates a new version
 *  and switches the old one off, so deliveries already graded keep the rules they were graded
 *  with. Editing an old version changes it in place. */
export async function saveGradingProfile(input: unknown): Promise<GradingResult> {
  const session = await requireSection("prices");
  if (!canManageGrading(session.role)) return { ok: false, error: E.forbidden };

  const i = (input ?? {}) as { id?: unknown; name?: unknown; effectiveFrom?: unknown; active?: unknown; rules?: unknown };
  const name = text(i.name, 80);
  if (name.length < 2) return { ok: false, error: E.name };
  const date = readDate(i.effectiveFrom);
  if (date === "invalid") return { ok: false, error: E.date };
  const effectiveFrom = date ?? new Date();

  const parsed = rulesSchema.safeParse(i.rules);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: E.rules,
      detail: first ? `${first.path.join(".") || "rules"}: ${first.message}` : undefined,
    };
  }
  const rules = parsed.data;
  const id = typeof i.id === "string" && i.id ? i.id : null;

  try {
    const result = await db.$transaction(async (tx: Tx) => {
      if (id) {
        const before = await tx.gradingProfile.findFirst({
          where: { id, organizationId: session.organizationId },
          select: { id: true, name: true, version: true, active: true },
        });
        if (!before) return { ok: false as const, error: E.notFound };

        // The profile in force is never rewritten: a new version takes over.
        if (before.active) {
          const version = await nextVersion(tx, session.organizationId, name);
          await tx.gradingProfile.updateMany({ where: { organizationId: session.organizationId, active: true }, data: { active: false } });
          const created = await tx.gradingProfile.create({
            data: { organizationId: session.organizationId, name, version, active: true, effectiveFrom, rules: json(rules) },
            select: { id: true, version: true },
          });
          await recordAudit(tx, {
            organizationId: session.organizationId,
            actorId: session.userId,
            action: "UPDATE",
            entity: "GradingProfile",
            entityId: created.id,
            label: `${name} v${created.version}`,
            changes: {
              version: { old: before.version, new: created.version },
              rules: { old: "previous version", new: "new version" },
            },
          });
          return { ok: true as const, id: created.id, version: created.version };
        }

        const clash = await tx.gradingProfile.findFirst({
          where: { organizationId: session.organizationId, name, version: before.version, NOT: { id } },
          select: { id: true },
        });
        if (clash) return { ok: false as const, error: E.duplicate };

        if (i.active === true) {
          await tx.gradingProfile.updateMany({
            where: { organizationId: session.organizationId, active: true, NOT: { id } },
            data: { active: false },
          });
        }
        await tx.gradingProfile.updateMany({
          where: { id, organizationId: session.organizationId },
          data: { name, effectiveFrom, active: i.active === true, rules: json(rules) },
        });
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actorId: session.userId,
          action: "UPDATE",
          entity: "GradingProfile",
          entityId: id,
          label: `${name} v${before.version}`,
          changes: {
            name: { old: before.name, new: name },
            effectiveFrom: { old: null, new: effectiveFrom },
            active: { old: before.active, new: i.active === true },
            rules: { old: "previous rules", new: "updated rules" },
          },
        });
        return { ok: true as const, id, version: before.version };
      }

      const version = await nextVersion(tx, session.organizationId, name);
      const activeCount = await tx.gradingProfile.count({ where: { organizationId: session.organizationId, active: true } });
      const active = i.active === true || activeCount === 0; // the first profile is always in force
      if (active) {
        await tx.gradingProfile.updateMany({ where: { organizationId: session.organizationId, active: true }, data: { active: false } });
      }
      const created = await tx.gradingProfile.create({
        data: { organizationId: session.organizationId, name, version, active, effectiveFrom, rules: json(rules) },
        select: { id: true, version: true },
      });
      await recordAudit(tx, {
        organizationId: session.organizationId,
        actorId: session.userId,
        action: "CREATE",
        entity: "GradingProfile",
        entityId: created.id,
        label: `${name} v${created.version}`,
        changes: { version: { old: null, new: created.version }, active: { old: null, new: active } },
      });
      return { ok: true as const, id: created.id, version: created.version };
    });

    if (!result.ok) return result;
    revalidatePath("/prices");
    revalidatePath("/new-delivery");
    revalidatePath("/deliveries");
    return result;
  } catch (e) {
    console.error("Saving grading profile failed:", e);
    return { ok: false, error: E.server };
  }
}

/** Create a new active version of the built-in rules; preserve prior profiles and deliveries. */
export async function restoreDefaultGradingProfile(): Promise<GradingAction> {
  const session = await requireSection("prices");
  if (!canManageGrading(session.role)) return { ok: false, error: E.forbidden };

  try {
    await db.$transaction(async (tx: Tx) => {
      const version = await nextVersion(tx, session.organizationId, DEFAULT_PROFILE_NAME);
      await tx.gradingProfile.updateMany({
        where: { organizationId: session.organizationId, active: true },
        data: { active: false },
      });
      const profile = await tx.gradingProfile.create({
        data: {
          organizationId: session.organizationId,
          name: DEFAULT_PROFILE_NAME,
          version,
          active: true,
          rules: json(DEFAULT_RULES),
        },
        select: { id: true, version: true },
      });
      await recordAudit(tx, {
        organizationId: session.organizationId,
        actorId: session.userId,
        action: "RESTORE_DEFAULTS",
        entity: "GradingProfile",
        entityId: profile.id,
        label: `${DEFAULT_PROFILE_NAME} v${profile.version}`,
        changes: {
          version: { old: null, new: profile.version },
          rules: { old: "current rules", new: "default rules" },
        },
      });
    });
    revalidatePath("/prices");
    revalidatePath("/new-delivery");
    revalidatePath("/deliveries");
    return { ok: true };
  } catch (e) {
    console.error("Restoring default grading rules failed:", e);
    return { ok: false, error: E.server };
  }
}

export async function activateGradingProfile(id: unknown): Promise<GradingAction> {
  const session = await requireSection("prices");
  if (!canManageGrading(session.role)) return { ok: false, error: E.forbidden };
  if (typeof id !== "string" || !id) return { ok: false, error: E.notFound };
  try {
    const before = await db.gradingProfile.findFirst({
      where: { id, organizationId: session.organizationId },
      select: { id: true, name: true, version: true, active: true },
    });
    if (!before) return { ok: false, error: E.notFound };
    if (!before.active) {
      await db.$transaction(async (tx: Tx) => {
        await tx.gradingProfile.updateMany({ where: { organizationId: session.organizationId, active: true }, data: { active: false } });
        await tx.gradingProfile.updateMany({ where: { id, organizationId: session.organizationId }, data: { active: true, effectiveFrom: new Date() } });
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actorId: session.userId,
          action: "ACTIVATE",
          entity: "GradingProfile",
          entityId: id,
          label: `${before.name} v${before.version}`,
          changes: { active: { old: false, new: true } },
        });
      });
      revalidatePath("/prices");
      revalidatePath("/new-delivery");
    }
    return { ok: true };
  } catch (e) {
    console.error("Activating grading profile failed:", e);
    return { ok: false, error: E.server };
  }
}

export async function deleteGradingProfile(id: unknown): Promise<GradingAction> {
  const session = await requireSection("prices");
  if (!canManageGrading(session.role)) return { ok: false, error: E.forbidden };
  if (typeof id !== "string" || !id) return { ok: false, error: E.notFound };
  try {
    const before = await db.gradingProfile.findFirst({
      where: { id, organizationId: session.organizationId },
      select: { id: true, name: true, version: true, active: true },
    });
    if (!before) return { ok: false, error: E.notFound };
    if (before.active) return { ok: false, error: E.activeDelete };

    const used = await db.delivery.count({ where: { gradingProfileId: id, organizationId: session.organizationId } });
    if (used > 0) return { ok: false, error: E.inUse };

    await db.$transaction(async (tx: Tx) => {
      await tx.gradingProfile.deleteMany({ where: { id, organizationId: session.organizationId } });
      await recordAudit(tx, {
        organizationId: session.organizationId,
        actorId: session.userId,
        action: "DELETE",
        entity: "GradingProfile",
        entityId: id,
        label: `${before.name} v${before.version}`,
        changes: { version: { old: before.version, new: null } },
      });
    });
    revalidatePath("/prices");
    return { ok: true };
  } catch (e) {
    console.error("Deleting grading profile failed:", e);
    return { ok: false, error: E.server };
  }
}
