import { db, type Tx } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import { resolveSmsConfig, type SmsConfig } from "./config";
import { resolvePayoutConfig, type PayoutConfig } from "@/lib/payouts/core";
import { isProvider, type ProviderId } from "@/lib/assistant/providers";

/** Per-organisation settings. Every value is encrypted at rest and only read on the server. */
export async function readSettings(organizationId: string, keys: string[]): Promise<Record<string, string | undefined>> {
  const rows = (await db.setting.findMany({ where: { organizationId, key: { in: keys } }, select: { key: true, valueEnc: true } })) as { key: string; valueEnc: string }[];
  const out: Record<string, string | undefined> = {};
  for (const r of rows) {
    try {
      out[r.key] = decrypt(r.valueEnc);
    } catch {
      out[r.key] = undefined; // unreadable (key changed): treat as not set
    }
  }
  return out;
}

/** A string saves it; null removes it. */
export async function writeSettings(tx: Tx, organizationId: string, entries: Record<string, string | null>): Promise<void> {
  for (const [key, value] of Object.entries(entries)) {
    if (value === null) await tx.setting.deleteMany({ where: { organizationId, key } });
    else await tx.setting.upsert({ where: { organizationId_key: { organizationId, key } }, create: { organizationId, key, valueEnc: encrypt(value) }, update: { valueEnc: encrypt(value) } });
  }
}

export const SMS_KEYS = ["sms.mode", "sms.username", "sms.pass", "sms.from"];
export const LLM_KEYS = ["llm.provider", "llm.model", "llm.apiKey", "llm.consent"];

/** The shop's AI model, or null when it is not switched on. It needs a key AND the shop's agreement to send data out. */
export async function getLlmConfig(organizationId: string): Promise<{ provider: ProviderId; model: string; apiKey: string } | null> {
  try {
    const s = await readSettings(organizationId, LLM_KEYS);
    const provider = s["llm.provider"] ?? "anthropic";
    const model = s["llm.model"];
    const apiKey = s["llm.apiKey"];
    return isProvider(provider) && model && apiKey && s["llm.consent"] ? { provider, model, apiKey } : null;
  } catch (e) {
    console.error("Could not read AI settings:", e);
    return null;
  }
}

export async function getSmsConfig(organizationId: string): Promise<SmsConfig> {
  try {
    return resolveSmsConfig(await readSettings(organizationId, SMS_KEYS), process.env);
  } catch (e) {
    console.error("Could not read SMS settings, using the environment:", e);
    return resolveSmsConfig({}, process.env);
  }
}

export const PAYOUT_KEYS = ["payout.mode", "payout.apiKey", "payout.privateKey", "payout.origin"];

/** Mobile-money payout settings for one organisation. A read failure means "not switched on", so payments fall back to the bank. */
export async function getPayoutConfig(organizationId: string): Promise<PayoutConfig> {
  try {
    return resolvePayoutConfig(await readSettings(organizationId, PAYOUT_KEYS), process.env);
  } catch (e) {
    console.error("Could not read payout settings, using the environment:", e);
    return resolvePayoutConfig({}, process.env);
  }
}
