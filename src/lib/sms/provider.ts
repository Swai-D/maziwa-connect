/** Sends one text message through messaging-service.co.tz.
 *  Mode: "mock" (default: nothing leaves the server), "test" (provider's test endpoint), "live". Settings come from the
 *  organisation's saved settings, then the environment.
 *  Never throws and never puts credentials in a message or an error. */
export type SmsResult = { ok: true; providerMessageId: string | null } | { ok: false; error: string };

import type { SmsConfig } from "@/lib/settings/config";

/** Status words the provider uses when it did not take the message (rejected, undeliverable, expired, failed, blocked). */
const REFUSED = /REJECT|UNDELIVER|EXPIRED|FAIL|BLOCK|INVALID/i;

/** Text from the provider, kept short and on one line before it goes into a log or the screen. */
const oneLine = (v: unknown): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim().slice(0, 140) : "");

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
    type Status = { groupName?: string; name?: string; description?: string };
    let body: { messages?: { messageId?: string | number; status?: Status }[]; messageId?: string | number; message?: string; error?: string } | null = null;
    try {
      body = JSON.parse(raw);
    } catch {
      /* not JSON */
    }
    const status = body?.messages?.[0]?.status;
    if (!res.ok) {
      const why = oneLine(body?.message ?? body?.error ?? status?.description);
      const hint = res.status === 401 || res.status === 403 ? "the username or password was not accepted" : why;
      return { ok: false, error: `Provider answered ${res.status}${hint ? ` (${hint})` : ""}` };
    }
    // The provider answers 200 even when it refuses the message (sender name not approved, no credit, bad number).
    // The reason is in the message's own status, so a 200 alone does not mean the message was accepted.
    if (status && REFUSED.test(`${status.groupName ?? ""} ${status.name ?? ""}`)) {
      const what = oneLine(status.name ?? status.groupName);
      const why = oneLine(status.description);
      return { ok: false, error: `Provider refused the message: ${what}${why ? ` (${why})` : ""}` };
    }
    const id = body?.messages?.[0]?.messageId ?? body?.messageId;
    return { ok: true, providerMessageId: id === undefined ? null : String(id) };
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.name === "TimeoutError" ? "Provider did not answer in time" : "Could not reach the provider" };
  }
}
