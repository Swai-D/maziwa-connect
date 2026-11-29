"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import { isLocale, type Key } from "@/i18n";
import { writeSettings } from "./store";

export type SettingsResult = { ok: true } | { ok: false; error: Key };

async function admin() {
  const s = await requireSection("settings");
  return s.role === "ADMIN" ? s : null;
}
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function saveOrganization(raw: { name: unknown; defaultLocale: unknown }): Promise<SettingsResult> {
  const session = await admin();
  if (!session) return { ok: false, error: "settings.err.role" };
  const name = text(raw.name, 80);
  if (name.length < 2) return { ok: false, error: "settings.org.err.name" };
  if (!isLocale(raw.defaultLocale)) return { ok: false, error: "settings.org.err.locale" };
  try {
    await db.$transaction(async (tx: Tx) => {
      const o = (await tx.organization.findUnique({ where: { id: session.organizationId }, select: { name: true, defaultLocale: true } })) as { name: string; defaultLocale: string };
      await tx.organization.update({ where: { id: session.organizationId }, data: { name, defaultLocale: raw.defaultLocale as string } });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "SETTINGS_ORG", entity: "Organization", entityId: session.organizationId, label: name, changes: { name: { old: o.name, new: name }, defaultLocale: { old: o.defaultLocale, new: raw.defaultLocale } } });
    });
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    console.error("Save organisation failed:", e);
    return { ok: false, error: "settings.err.server" };
  }
}

/** An empty password keeps the saved one; clearPassword removes it. The password is never written to the audit log. */
export async function saveSms(raw: { mode: unknown; username: unknown; password: unknown; clearPassword: unknown; from: unknown }): Promise<SettingsResult> {
  const session = await admin();
  if (!session) return { ok: false, error: "settings.err.role" };
  if (raw.mode !== "mock" && raw.mode !== "test" && raw.mode !== "live") return { ok: false, error: "settings.sms.err.mode" };
  const from = text(raw.from, 11);
  if (from && !/^[A-Za-z0-9 ]{1,11}$/.test(from)) return { ok: false, error: "settings.sms.err.from" };
  const username = text(raw.username, 80);
  const password = typeof raw.password === "string" ? raw.password.slice(0, 200) : "";
  try {
    await db.$transaction(async (tx: Tx) => {
      await writeSettings(tx, session.organizationId, {
        "sms.mode": raw.mode as string,
        "sms.username": username || null,
        "sms.from": from || null,
        ...(raw.clearPassword === true ? { "sms.password": null } : password ? { "sms.password": password } : {}),
      });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "SETTINGS_SMS", entity: "Setting", entityId: "sms", label: raw.mode as string, changes: { mode: { old: null, new: raw.mode }, ...(password || raw.clearPassword === true ? { password: { old: "••••", new: raw.clearPassword === true ? "removed" : "changed" } } : {}) } });
    });
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    console.error("Save SMS settings failed:", e);
    return { ok: false, error: "settings.err.server" };
  }
}

export async function saveLlm(raw: { provider: unknown; model: unknown; apiKey: unknown; clearKey: unknown }): Promise<SettingsResult> {
  const session = await admin();
  if (!session) return { ok: false, error: "settings.err.role" };
  if (raw.provider !== "anthropic" && raw.provider !== "openai") return { ok: false, error: "settings.ai.err.provider" };
  const model = text(raw.model, 80);
  if (!model) return { ok: false, error: "settings.ai.err.model" };
  const key = typeof raw.apiKey === "string" ? raw.apiKey.trim().slice(0, 300) : "";
  try {
    await db.$transaction(async (tx: Tx) => {
      await writeSettings(tx, session.organizationId, {
        "llm.provider": raw.provider as string,
        "llm.model": model,
        ...(raw.clearKey === true ? { "llm.apiKey": null } : key ? { "llm.apiKey": key } : {}),
      });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "SETTINGS_AI", entity: "Setting", entityId: "llm", label: `${raw.provider} ${model}`, changes: { provider: { old: null, new: raw.provider }, model: { old: null, new: model }, ...(key || raw.clearKey === true ? { apiKey: { old: "••••", new: raw.clearKey === true ? "removed" : "changed" } } : {}) } });
    });
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    console.error("Save AI settings failed:", e);
    return { ok: false, error: "settings.err.server" };
  }
}
