import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { PAYMENT_INCLUDE, toPaymentJson, type PaymentRow } from "./service";
import { sign } from "./webhook";

/** Tell the bank a payment request exists (webhook `payment_request.created`). Best effort: the bank can
 *  always poll the API, so a failed webhook is logged, never allowed to break an approval. */
export async function notifyBank(clientId: string, paymentId: string): Promise<void> {
  const started = Date.now();
  let path = "(webhook)";
  let organizationId: string | null = null;
  try {
    const client = (await db.bankClient.findUnique({ where: { id: clientId } })) as { organizationId: string; webhookUrl: string | null; webhookSecretEnc: string | null; active: boolean } | null;
    if (!client || !client.active || !client.webhookUrl || !client.webhookSecretEnc) return; // no webhook configured: nothing to do
    organizationId = client.organizationId;
    const url = new URL(client.webhookUrl);
    path = `${url.origin}${url.pathname}`; // never log the query string: it may carry a token

    const p = (await db.paymentRequest.findFirst({ where: { id: paymentId }, include: PAYMENT_INCLUDE })) as PaymentRow | null;
    if (!p) return;
    const body = JSON.stringify({ event: "payment_request.created", created_at: new Date().toISOString(), data: toPaymentJson(p) });
    const t = Math.floor(Date.now() / 1000);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(client.webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "Agrismart-Webhook/1", "X-Agrismart-Event": "payment_request.created", "X-Agrismart-Signature": sign(decrypt(client.webhookSecretEnc), t, body) },
        body,
        signal: ctrl.signal,
        redirect: "error", // a redirect could send the signed payload somewhere else
      });
      await log(organizationId, clientId, path, res.status, res.ok, Date.now() - started, res.ok ? null : "webhook_failed");
    } finally {
      clearTimeout(timer);
    }
  } catch (e) {
    console.error("Webhook failed:", (e as Error).name);
    await log(organizationId, clientId, path, 0, false, Date.now() - started, (e as Error).name === "AbortError" ? "webhook_timeout" : "webhook_failed");
  }
}

async function log(organizationId: string | null, bankClientId: string, path: string, status: number, ok: boolean, durationMs: number, note: string | null) {
  try {
    await db.bankApiLog.create({ data: { organizationId, bankClientId, direction: "OUT", method: "POST", path, status, ok, durationMs, note } });
  } catch (e) {
    console.error("Could not write the bank API log:", e);
  }
}

/** After a request is sent: a bank gets its webhook; the mobile-money rail pays straight away. */
export async function afterDispatch(out: { clientId: string; paymentId: string; viaAggregator: boolean }): Promise<void> {
  if (out.viaAggregator) {
    const { runPayout } = await import("@/lib/payouts/service");
    await runPayout(out.paymentId);
  } else await notifyBank(out.clientId, out.paymentId);
}
