"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { diffFields, recordAudit, type Changes } from "@/lib/audit";
import { farmerScope } from "@/lib/farmers/queries";
import { eatDay } from "@/lib/statements/core";
import type { Key } from "@/i18n";
import { ERR, validateAnimal, type FieldErrors } from "./schema";

export type SaveResult = { ok: true; id: string; created: boolean } | { ok: false; fields?: FieldErrors; error?: Key };

const TRACKED = ["tag", "sex", "breed", "birthDate", "status", "lastVaccinatedAt"] as const;
const asDate = (s: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);

/** Add an animal (no id) or change one (with id). Same checks either way. */
export async function saveAnimal(input: unknown): Promise<SaveResult> {
  const session = await requireSection("farmers"); // re-checked here: the page is not the gate
  const v = validateAnimal(input, eatDay(new Date()));
  if (!v.ok) return { ok: false, fields: v.fields, error: v.error };
  const { id, farmerId, data } = v;

  try {
    const farmer = await db.farmer.findFirst({ where: { id: farmerId, ...farmerScope(session) }, select: { id: true, code: true } });
    if (!farmer) return { ok: false, error: ERR.notFound };

    const clash = await db.animal.findFirst({
      where: { farmerId: farmer.id, tag: data.tag, ...(id ? { NOT: { id } } : {}) },
      select: { id: true },
    });
    if (clash) return { ok: false, fields: { tag: ERR.tagTaken } };

    const values = {
      tag: data.tag,
      sex: data.sex,
      breed: data.breed,
      birthDate: asDate(data.birthDate),
      status: data.status,
      lastVaccinatedAt: asDate(data.lastVaccinatedAt),
    };

    if (!id) {
      const created = await db.$transaction(async (tx: Tx) => {
        const animal = await tx.animal.create({
          data: { organizationId: session.organizationId, farmerId: farmer.id, ...values },
          select: { id: true },
        });
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actorId: session.userId,
          action: "CREATE",
          entity: "Animal",
          entityId: animal.id,
          label: `${farmer.code} · ${data.tag}`,
        });
        return animal as { id: string };
      });
      revalidatePath(`/farmers/${farmer.id}`);
      return { ok: true, id: created.id, created: true };
    }

    const before = await db.animal.findFirst({ where: { id, farmerId: farmer.id, organizationId: session.organizationId } });
    if (!before) return { ok: false, error: ERR.notFound };

    const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
    const oldView = { tag: before.tag, sex: before.sex, breed: before.breed, birthDate: day(before.birthDate), status: before.status, lastVaccinatedAt: day(before.lastVaccinatedAt) };
    const changes: Changes = diffFields(oldView, { ...data }, TRACKED) ?? {};

    await db.$transaction(async (tx: Tx) => {
      await tx.animal.update({ where: { id }, data: values });
      if (Object.keys(changes).length) {
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actorId: session.userId,
          action: "UPDATE",
          entity: "Animal",
          entityId: id,
          label: `${farmer.code} · ${data.tag}`,
          changes,
        });
      }
    });
    revalidatePath(`/farmers/${farmer.id}`);
    return { ok: true, id, created: false };
  } catch (e) {
    console.error("Saving animal failed:", e);
    return { ok: false, error: ERR.server };
  }
}
