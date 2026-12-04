import { db, type Tx } from "@/lib/db";
import { isLocale } from "@/i18n";
import { maskPhone } from "@/lib/phone";
import { getSmsConfig } from "@/lib/settings/store";
import { sendViaProvider } from "./provider";
import { buildSms, type SmsKind } from "./templates";

/** Write the message down inside the caller's transaction (so "approved" and "SMS queued" are saved together),
 *  then send it after the transaction with deliverSms. One message per kind per delivery. */
export async function queueSms(tx: Tx, a: { organizationId: string; deliveryId: string; kind: SmsKind }): Promise<string | null> {
  const d = (await tx.delivery.findFirst({
    where: { id: a.deliveryId, organizationId: a.organizationId },
    select: { number: true, trackingCode: true, litres: true, pricePerLitre: true, totalAmount: true, paymentRequest: { select: { bankReference: true } }, farmer: { select: { phone: true, locale: true } } },
  })) as { number: string; trackingCode: string | null; litres: unknown; pricePerLitre: unknown; totalAmount: unknown; paymentRequest?: { bankReference: string | null } | null; farmer: { phone?: string | null; locale?: string | null } } | null;
  if (!d || d.totalAmount === null || !d.farmer.phone) return null;
  const reference = `${a.kind}:${a.deliveryId}`;
  if (await tx.smsMessage.findFirst({ where: { organizationId: a.organizationId, reference }, select: { id: true } })) return null;
  const body = buildSms(a.kind, isLocale(d.farmer.locale) ? d.farmer.locale : "sw", {
    number: d.number,
    litres: Number(d.litres),
    pricePerLitre: d.pricePerLitre === null ? null : Number(d.pricePerLitre),
    total: Number(d.totalAmount),
    bankReference: d.paymentRequest?.bankReference ?? null,
    trackingCode: d.trackingCode,
  });
  const m = (await tx.smsMessage.create({ data: { organizationId: a.organizationId, deliveryId: a.deliveryId, toPhone: d.farmer.phone, body, reference }, select: { id: true } })) as { id: string };
  return m.id;
}

/** Send a queued message and record the outcome. Safe to call twice: only one caller wins the claim. Never throws. */
export async function deliverSms(id: string | null | undefined): Promise<void> {
  if (!id) return;
  try {
    const claimed = await db.smsMessage.updateMany({ where: { id, status: "QUEUED", sentAt: null }, data: { sentAt: new Date() } });
    if (claimed.count !== 1) return;
    const m = (await db.smsMessage.findUnique({ where: { id }, select: { organizationId: true, toPhone: true, body: true, reference: true } })) as { organizationId: string; toPhone: string; body: string; reference: string | null } | null;
    if (!m) return;
    const r = await sendViaProvider(await getSmsConfig(m.organizationId), m.toPhone, m.body, m.reference ?? id);
    if (r.ok) await db.smsMessage.update({ where: { id }, data: { status: "SENT", providerMessageId: r.providerMessageId, error: null } });
    else {
      console.error(`SMS to ${maskPhone(m.toPhone)} failed: ${r.error}`);
      await db.smsMessage.update({ where: { id }, data: { status: "FAILED", error: r.error } });
    }
  } catch (e) {
    console.error("SMS delivery error:", e);
  }
}
