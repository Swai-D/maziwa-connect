"use server";

import { revalidatePath } from "next/cache";
import { db, type Tx } from "@/lib/db";
import { requireSection } from "@/lib/auth/guard";
import { recordAudit } from "@/lib/audit";
import { isLocale, type Key } from "@/i18n";
import { getLlmConfig, readSettings, writeSettings, LLM_KEYS } from "./store";
import { isProvider } from "@/lib/assistant/providers";
import { callModel } from "@/lib/assistant/llm";
import { normalizePem } from "@/lib/payouts/core";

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
        ...(raw.clearPassword === true ? { "sms.pass": null } : password ? { "sms.pass": password } : {}),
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

export async function saveLlm(raw: { provider: unknown; model: unknown; apiKey: unknown; clearKey: unknown; consent: unknown }): Promise<SettingsResult> {
  const session = await admin();
  if (!session) return { ok: false, error: "settings.err.role" };
  if (!isProvider(raw.provider)) return { ok: false, error: "settings.ai.err.provider" };
  const model = text(raw.model, 120);
  if (!model) return { ok: false, error: "settings.ai.err.model" };
  const key = typeof raw.apiKey === "string" ? raw.apiKey.trim().slice(0, 300) : "";
  try {
    const saved = await readSettings(session.organizationId, LLM_KEYS);
    const keepsKey = !key && raw.clearKey !== true && !!saved["llm.apiKey"];
    // A saved key belongs to one company: never send it to another.
    if (keepsKey && (saved["llm.provider"] ?? "anthropic") !== raw.provider) return { ok: false, error: "settings.ai.err.newKey" };
    const hasKey = raw.clearKey !== true && (!!key || keepsKey);
    if (hasKey && raw.consent !== true) return { ok: false, error: "settings.ai.err.consent" };
    await db.$transaction(async (tx: Tx) => {
      await writeSettings(tx, session.organizationId, {
        "llm.provider": raw.provider as string,
        "llm.model": model,
        "llm.consent": hasKey ? (saved["llm.consent"] ?? new Date().toISOString()) : null,
        ...(raw.clearKey === true ? { "llm.apiKey": null } : key ? { "llm.apiKey": key } : {}),
      });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "SETTINGS_AI", entity: "Setting", entityId: "llm", label: `${raw.provider} ${model}`, changes: { provider: { old: null, new: raw.provider }, model: { old: null, new: model }, consent: { old: null, new: hasKey }, ...(key || raw.clearKey === true ? { apiKey: { old: "••••", new: raw.clearKey === true ? "removed" : "changed" } } : {}) } });
    });
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    console.error("Save AI settings failed:", e);
    return { ok: false, error: "settings.err.server" };
  }
}

/** Mobile-money payouts (Selcom). Empty secret fields keep what is saved; the clear flags remove them. Secrets never go to the audit log. */
export async function savePayouts(raw: { mode: unknown; apiKey: unknown; privateKey: unknown; origin: unknown; clearKeys: unknown }): Promise<SettingsResult> {
  const session = await admin();
  if (!session) return { ok: false, error: "settings.err.role" };
  if (raw.mode !== "off" && raw.mode !== "mock" && raw.mode !== "sandbox" && raw.mode !== "live") return { ok: false, error: "settings.payout.err.mode" };
  const apiKey = text(raw.apiKey, 200);
  const pem = typeof raw.privateKey === "string" ? normalizePem(raw.privateKey.slice(0, 6000)) : null;
  if (pem && !/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(pem)) return { ok: false, error: "settings.payout.err.key" };
  const origin = text(raw.origin, 120).replace(/\/+$/, "");
  if (origin && !/^https?:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(origin)) return { ok: false, error: "settings.payout.err.origin" };
  const clear = raw.clearKeys === true;
  try {
    await db.$transaction(async (tx: Tx) => {
      await writeSettings(tx, session.organizationId, {
        "payout.mode": raw.mode === "off" ? null : (raw.mode as string),
        "payout.origin": origin || null,
        ...(clear ? { "payout.apiKey": null, "payout.privateKey": null } : { ...(apiKey ? { "payout.apiKey": apiKey } : {}), ...(pem ? { "payout.privateKey": pem } : {}) }),
      });
      await recordAudit(tx, { organizationId: session.organizationId, actorId: session.userId, action: "SETTINGS_PAYOUT", entity: "Setting", entityId: "payout", label: raw.mode as string, changes: { mode: { old: null, new: raw.mode }, ...(apiKey || pem || clear ? { keys: { old: "••••", new: clear ? "removed" : "changed" } } : {}) } });
    });
    revalidatePath("/settings");
    return { ok: true };
  } catch (e) {
    console.error("Save payout settings failed:", e);
    return { ok: false, error: "settings.err.server" };
  }
}

/** Sends one tiny question with the saved settings, so a wrong key or model shows up here and not in front of a user. */
export async function testLlm(): Promise<SettingsResult> {
  const session = await admin();
  if (!session) return { ok: false, error: "settings.err.role" };
  const cfg = await getLlmConfig(session.organizationId);
  if (!cfg) return { ok: false, error: "settings.ai.err.notReady" };
  const r = await callModel({ ...cfg, system: "Reply with the single word OK.", messages: [{ role: "user", content: "Connection test." }] });
  return r.ok ? { ok: true } : { ok: false, error: `assistant.ai.${r.error}` };
}
