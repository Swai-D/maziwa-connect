"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import { isLocale, type Key } from "@/i18n";
import { readSettings, writeSettings } from "@/lib/settings/store";
import { deliverSms } from "@/lib/sms/service";
import { ALERT_PHONES_KEY, MAX_ALERT_PHONES, buildWarningSms, parseAlertPhones } from "./alerts";
import { getWarnings } from "./queries";

export type AlertResult = { ok: true; sent?: number } | { ok: false; error: Key };

/** Who receives the warning texts. Admins only. */
export async function saveAlertPhones(raw: unknown): Promise<AlertResult> {
  const session = await requireSection("models");
  if (session.role !== "ADMIN") return { ok: false, error: "models.alert.err.role" };
  const { phones, invalid } = parseAlertPhones(typeof raw === "string" ? raw.slice(0, 400) : "");
  if (invalid.length) return { ok: false, error: "models.alert.err.invalid" };
  if (phones.length > MAX_ALERT_PHONES) return { ok: false, error: "models.alert.err.tooMany" };
  try {
    await db.$transaction(async (tx: Tx) => {
      await writeSettings(tx, session.organizationId, { [ALERT_PHONES_KEY]: phones.length ? phones.join(",") : null });
      // The numbers themselves stay out of the log: only how many there are.
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "SETTINGS_ALERT_PHONES", entity: "Setting", entityId: ALERT_PHONES_KEY, changes: { count: { old: null, new: phones.length } } });
    });
    revalidatePath("/models");
    return { ok: true };
  } catch (e) {
    console.error("Saving alert phones failed:", e);
    return { ok: false, error: "models.alert.err.server" };
  }
}

/** Text the current early warnings to the alert numbers. One text per number per day, so pressing twice never double-sends. */
export async function sendMilkWarnings(): Promise<AlertResult> {
  const session = await requireSection("models");
  if (session.role !== "ADMIN" && session.role !== "CENTER_MANAGER") return { ok: false, error: "models.alert.err.role" };
  try {
    const [{ asOf, warnings }, stored, org] = await Promise.all([
      getWarnings(session.organizationId),
      readSettings(session.organizationId, [ALERT_PHONES_KEY]),
      db.organization.findFirst({ where: { id: session.organizationId }, select: { defaultLocale: true } }) as Promise<{ defaultLocale: string } | null>,
    ]);
    const phones = (stored[ALERT_PHONES_KEY] ?? "").split(",").filter(Boolean);
    if (!phones.length) return { ok: false, error: "models.alert.err.noPhones" };
    if (!warnings.length) return { ok: false, error: "models.alert.err.noWarnings" };
    const body = buildWarningSms(isLocale(org?.defaultLocale) ? org.defaultLocale : "sw", warnings);
    const ids: string[] = [];
    await db.$transaction(async (tx: Tx) => {
      for (const phone of phones) {
        const reference = `milkwarn:${asOf}:${phone}`;
        if (await tx.smsMessage.findFirst({ where: { organizationId: session.organizationId, reference }, select: { id: true } })) continue;
        const m = (await tx.smsMessage.create({ data: { organizationId: session.organizationId, toPhone: phone, body, reference }, select: { id: true } })) as { id: string };
        ids.push(m.id);
      }
      if (ids.length) await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "MILK_WARNING_SMS", entity: "SmsMessage", entityId: ids[0], label: asOf, changes: { texts: { old: 0, new: ids.length }, farmers: { old: 0, new: warnings.length } } });
    });
    if (!ids.length) return { ok: false, error: "models.alert.err.already" };
    after(async () => {
      for (const id of ids) await deliverSms(id);
    });
    revalidatePath("/models");
    return { ok: true, sent: ids.length };
  } catch (e) {
    console.error("Sending milk warnings failed:", e);
    return { ok: false, error: "models.alert.err.server" };
  }
}
