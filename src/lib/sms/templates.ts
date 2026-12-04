import { createT, type Locale } from "@/i18n";
import { formatTrackingCode } from "@/lib/track";

export type SmsKind = "approved" | "paid";
export type SmsFacts = { number: string; litres: number; pricePerLitre: number | null; total: number; bankReference: string | null; trackingCode: string | null };

const money = (n: number) => Math.round(n).toLocaleString("en-US");
const num = (n: number) => String(Number(n.toFixed(2)));

/** The farmer's text message, in the farmer's language. Plain characters only so it fits a normal SMS. */
export function buildSms(kind: SmsKind, locale: Locale, f: SmsFacts): string {
  const t = createT(locale);
  const code = f.trackingCode ? formatTrackingCode(f.trackingCode) : "-";
  if (kind === "paid") return t("sms.msg.paid", { number: f.number, total: money(f.total), ref: f.bankReference ?? "-", code });
  return t("sms.msg.approved", { number: f.number, litres: num(f.litres), price: money(f.pricePerLitre ?? 0), total: money(f.total), code });
}
