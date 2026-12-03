"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { diffFields, recordAudit, type Changes } from "@/lib/audit";
import { encrypt } from "@/lib/crypto";
import { roomFor } from "@/lib/platform/limit-check";
import { maskPhone } from "@/lib/phone";
import { formatNumber, nextSequence } from "@/lib/sequence";
import type { Key } from "@/i18n";
import { farmerScope } from "./queries";
import { ERR, validateFarmer, type FieldErrors } from "./schema";

export type SaveResult =
  | { ok: true; id: string; code: string; created: boolean }
  | { ok: false; fields?: FieldErrors; error?: Key };

const TRACKED = ["fullName", "phone", "locale", "payoutChannel", "consent", "creditConsent", "insuranceConsent", "analysisConsent"] as const;

/** Create a farmer (no id) or change one (with id). Same checks either way. */
export async function saveFarmer(input: unknown): Promise<SaveResult> {
  const session = await requireSection("farmers"); // re-checked here: the page is not the gate
  const v = validateFarmer(input);
  if (!v.ok) return { ok: false, fields: v.fields, error: v.error };
  const { id, data } = v;

  try {
    // Same phone twice in one organisation is almost always a duplicate registration.
    const clash = await db.farmer.findFirst({
      where: { organizationId: session.organizationId, phone: data.phone, ...(id ? { NOT: { id } } : {}) },
      select: { id: true },
    });
    if (clash) return { ok: false, fields: { phone: ERR.phoneTaken } };

    const accountEnc = data.payoutAccount ? encrypt(data.payoutAccount) : null;

    if (!id) {
      const full = await roomFor(db, session.organizationId, "farmers");
      if (full) return { ok: false, error: full };
      const center = session.centerId
        ? { id: session.centerId }
        : await db.center.findFirst({ where: { organizationId: session.organizationId }, select: { id: true } });
      if (!center) return { ok: false, error: ERR.noCenter };

      const created = await db.$transaction(async (tx: Tx) => {
        const code = formatNumber("FM", await nextSequence(tx, session.organizationId, "farmer"));
        const farmer = await tx.farmer.create({
          data: {
            organizationId: session.organizationId,
            centerId: center.id,
            code,
            fullName: data.fullName,
            phone: data.phone,
            locale: data.locale,
            payoutChannel: data.payoutChannel,
            payoutAccountEnc: accountEnc,
            consentAt: data.consent ? new Date() : null,
            creditConsentAt: data.creditConsent ? new Date() : null,
            insuranceConsentAt: data.insuranceConsent ? new Date() : null,
            analysisConsentAt: data.analysisConsent ? new Date() : null,
          },
          select: { id: true, code: true },
        });
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actorId: session.userId,
          action: "CREATE",
          entity: "Farmer",
          entityId: farmer.id,
          label: farmer.code,
        });
        return farmer as { id: string; code: string };
      });
      revalidatePath("/farmers");
      return { ok: true, id: created.id, code: created.code, created: true };
    }

    const before = await db.farmer.findFirst({ where: { id, ...farmerScope(session) } });
    if (!before) return { ok: false, error: ERR.notFound };

    const oldView = { ...before, consent: before.consentAt !== null, creditConsent: before.creditConsentAt !== null, insuranceConsent: before.insuranceConsentAt !== null, analysisConsent: before.analysisConsentAt !== null };
    const newView = { ...before, ...data, consent: data.consent, creditConsent: data.creditConsent, insuranceConsent: data.insuranceConsent, analysisConsent: data.analysisConsent };
    const changes: Changes = diffFields(oldView, newView, TRACKED) ?? {};
    // Logs never hold a full phone number.
    if (changes.phone) changes.phone = { old: maskPhone(before.phone), new: maskPhone(data.phone) };
    if (accountEnc) changes.payoutAccount = { old: "hidden", new: "changed" }; // never log the account itself

    await db.$transaction(async (tx: Tx) => {
      await tx.farmer.updateMany({
        where: { id, organizationId: session.organizationId },
        data: {
          fullName: data.fullName,
          phone: data.phone,
          locale: data.locale,
          payoutChannel: data.payoutChannel,
          ...(accountEnc ? { payoutAccountEnc: accountEnc } : {}),
          // Keep the original consent date while consent stays given.
          consentAt: data.consent ? (before.consentAt ?? new Date()) : null,
          creditConsentAt: data.creditConsent ? (before.creditConsentAt ?? new Date()) : null,
          insuranceConsentAt: data.insuranceConsent ? (before.insuranceConsentAt ?? new Date()) : null,
          analysisConsentAt: data.analysisConsent ? (before.analysisConsentAt ?? new Date()) : null,
        },
      });
      if (Object.keys(changes).length) {
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actorId: session.userId,
          action: "UPDATE",
          entity: "Farmer",
          entityId: id,
          label: before.code,
          changes,
        });
      }
    });
    revalidatePath("/farmers");
    revalidatePath(`/farmers/${id}`);
    return { ok: true, id, code: before.code, created: false };
  } catch (e) {
    console.error("Saving farmer failed:", e);
    return { ok: false, error: ERR.server };
  }
}
