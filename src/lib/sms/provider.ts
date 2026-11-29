/** Sends one text message through messaging-service.co.tz.
 *  SMS_MODE: "mock" (default: nothing leaves the server), "test" (provider's test endpoint), "live".
 *  Never throws and never puts credentials in a message or an error. */
export type SmsResult = { ok: true; providerMessageId: string | null } | { ok: false; error: string };

export function smsMode(): "mock" | "test" | "live" {
  const m = process.env.SMS_MODE;
  return m === "live" || m === "test" ? m : "mock";
}

export async function sendViaProvider(to: string, text: string, reference: string): Promise<SmsResult> {
  const mode = smsMode();
  if (mode === "mock") return { ok: true, providerMessageId: `mock-${Date.now().toString(36)}` };

  const user = process.env.SMS_USERNAME;
  const pass = process.env.SMS_PASSWORD;
  if (!user || !pass) return { ok: false, error: "SMS credentials are not set" };
  const base = (process.env.SMS_BASE_URL || "https://messaging-service.co.tz").replace(/\/+$/, "");
  const path = mode === "test" ? "/api/sms/v1/test/text/single" : "/api/sms/v1/text/single";
  try {
    const res = await fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}` },
      body: JSON.stringify({ from: process.env.SMS_FROM || "MAZIWA", to, text, reference }),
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
