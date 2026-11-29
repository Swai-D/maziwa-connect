/** Sends one text message through messaging-service.co.tz.
 *  Mode: "mock" (default: nothing leaves the server), "test" (provider's test endpoint), "live". Settings come from the
 *  organisation's saved settings, then the environment.
 *  Never throws and never puts credentials in a message or an error. */
export type SmsResult = { ok: true; providerMessageId: string | null } | { ok: false; error: string };

import type { SmsConfig } from "@/lib/settings/config";

export async function sendViaProvider(cfg: SmsConfig, to: string, text: string, reference: string): Promise<SmsResult> {
  if (cfg.mode === "mock") return { ok: true, providerMessageId: `mock-${Date.now().toString(36)}` };
  if (!cfg.username || !cfg.password) return { ok: false, error: "SMS credentials are not set" };
  const path = cfg.mode === "test" ? "/api/sms/v1/test/text/single" : "/api/sms/v1/text/single";
  try {
    const res = await fetch(cfg.baseUrl + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Basic ${Buffer.from(`${cfg.username}:${cfg.password}`).toString("base64")}` },
      body: JSON.stringify({ from: cfg.from, to, text, reference }),
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    const raw = await res.text();
    let body: { messages?: { messageId?: string | number }[]; messageId?: string | number } | null = null;
    try {
      body = JSON.parse(raw);
    } catch {
      /* not JSON */
    }
    if (!res.ok) return { ok: false, error: `Provider answered ${res.status}` };
    const id = body?.messages?.[0]?.messageId ?? body?.messageId;
    return { ok: true, providerMessageId: id === undefined ? null : String(id) };
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.name === "TimeoutError" ? "Provider did not answer in time" : "Could not reach the provider" };
  }
}
